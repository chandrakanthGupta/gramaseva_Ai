from datetime import datetime, timedelta, timezone
from io import BytesIO
from secrets import compare_digest
from typing import Annotated, Literal
from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, Field
from config import ADMIN_KEY, SUPABASE_URL, USE_SUPABASE, UPLOADS_DIR
from db import call
import local_store as local
from photos import image_from
from routers import residents

router = APIRouter()
Category = Literal["garbage_dump", "drainage", "open_defecation", "water_stagnation", "other"]
Status = Literal["Pending", "Accepted", "NeedsPhoto", "SiteCheck", "Resolved"]
BUCKET = "/storage/v1/object/report-photos/"
TABLE = "/rest/v1/reports"
IST = timezone(timedelta(hours=5, minutes=30))
PublicFields = "id,location,category,description,status,created_at,photo_path,photo_url"
Resident = Annotated[dict, Depends(residents.current)]
Offset = Annotated[int, Query(ge=0)]


class StatusUpdate(BaseModel):
    status: Status
    reason: str = Field(default="", max_length=300)


class AccessUpdate(BaseModel):
    suspended: bool
    reason: str = Field(default="", max_length=300)


def require_admin(x_admin_key: str = Header(default="")):
    if not ADMIN_KEY or not compare_digest(x_admin_key.encode(), ADMIN_KEY.encode()):
        raise HTTPException(403, "Invalid or missing admin key")


@router.post("/admin/login", dependencies=[Depends(require_admin)])
async def admin_login():
    return {"role": "panchayat_admin"}


@router.post("/admin/recovery-code", dependencies=[Depends(require_admin)])
async def issue_recovery(request: Request, body: residents.Name):
    account = await residents.find(request, "username", body.username.lower())
    if not account or not account.get("password_hash"):
        raise HTTPException(404, "residentMissing")
    expiry = int(datetime.now(IST).timestamp()) + 900
    return {"code": residents.recovery_code(account, expiry)}


@router.patch("/admin/residents/{resident_id}", dependencies=[Depends(require_admin)])
async def moderate(request: Request, resident_id: UUID, body: AccessUpdate):
    if body.suspended and not body.reason.strip():
        raise HTTPException(422, "reasonRequired")
    if not await residents.update(request, "id", str(resident_id), {
        "suspended": body.suspended, "reason": body.reason.strip() if body.suspended else ""}):
        raise HTTPException(404, "Account not found")
    return {"ok": True}


async def listing(request, category, status, offset, *, admin=False, owner=None):
    filters = {k:v for k,v in (("category",category),("status",status),("resident_id",owner)) if v and v!="all"}
    fields = PublicFields + (",review_note" if admin or owner else "")
    if USE_SUPABASE:
        selection = fields + (",resident_id,residents(username,suspended,reason)" if admin else "")
        params = {"select":selection, "order":"created_at.desc,id.desc", "limit":20, "offset":offset}
        params.update({k:"eq."+v for k,v in filters.items()})
        rows = (await call(request,"GET",TABLE,params=params)).json()
        paths = [r["photo_path"] for r in rows if r.get("photo_path")]
        if paths:
            urls = (await call(request,"POST","/storage/v1/object/sign/report-photos",
                               json={"expiresIn":3600,"paths":paths})).json()
            signed = {item["path"]:item.get("signedURL") for item in urls}
            for row in rows:
                url = signed.get(row.get("photo_path"))
                if url:
                    row["photo_url"] = SUPABASE_URL+"/storage/v1"+url
    else:
        with local.LOCK:
            data = local._read_runtime()
        accounts = {a["id"]:a for a in data.get("residents",[])} if admin else {}
        matches = [r for r in data["reports"] if all(r.get(k)==v for k,v in filters.items())]
        matches.sort(key=lambda r:(r["created_at"],r["id"]), reverse=True)
        rows = []
        for r in matches[offset:offset+20]:
            row = {k:r.get(k) for k in fields.split(",")}
            if admin:
                row["resident_id"] = r.get("resident_id")
                a = accounts.get(row["resident_id"])
                row["residents"] = {k:a[k] for k in ("username","suspended","reason")} if a else None
            rows.append(row)
    for r in rows:
        r.pop("photo_path",None)
    return rows


@router.get("/reports")
async def reports(request: Request, category: str="", status: str="", offset: Offset=0):
    return await listing(request, category, status, offset)


@router.get("/admin/reports", dependencies=[Depends(require_admin)])
async def admin_reports(request: Request, category: str="", status: str="", offset: Offset=0):
    return await listing(request, category, status, offset, admin=True)


@router.get("/resident/reports")
async def mine(request: Request, account: Resident, offset: Offset=0):
    return {"username":account["username"], "suspended":account["suspended"], "reason":account["reason"],
            "reports":await listing(request,"","",offset,owner=account["id"])}


async def jpeg(photo):
    image = await image_from(photo)
    image.thumbnail((1440,1440))
    buffer = BytesIO()
    image.save(buffer,"JPEG",quality=82)
    return buffer.getvalue()


def allowed(account):
    if account["suspended"]:
        raise HTTPException(403,"reportSuspended")


async def save_photo(request, account, payload, fields, report_id=None):
    path = f"{uuid4()}.jpg"
    owner = account["id"]
    if not USE_SUPABASE:
        with local.LOCK:
            data = local._read_runtime()
            allowed(next(a for a in data["residents"] if a["id"]==owner))
            now = datetime.now(IST)
            if report_id:
                entry = next((r for r in data["reports"] if r["id"]==report_id and r.get("resident_id")==owner and r["status"]=="NeedsPhoto"),None)
                if not entry:
                    raise HTTPException(409,"correctionUnavailable")
            else:
                midnight = now.replace(hour=0,minute=0,second=0,microsecond=0)
                count = sum(r.get("resident_id")==owner and datetime.fromisoformat(r["created_at"])>=midnight for r in data["reports"])
                if count>=5:
                    raise HTTPException(429,"dailyLimit")
                entry = dict(id=str(uuid4()), resident_id=owner, created_at=now.isoformat(), **fields)
                data["reports"].append(entry)
            old = entry.get("photo_path")
            entry.update(status="Pending",review_note="",photo_path=path,photo_url=str(request.base_url).rstrip("/")+"/uploads/"+path)
            UPLOADS_DIR.mkdir(parents=True,exist_ok=True)
            dest = UPLOADS_DIR/path
            try:
                dest.write_bytes(payload)
                local._write_runtime(data)
            except OSError:
                dest.unlink(missing_ok=True)
                raise
            if old:
                (UPLOADS_DIR/old).unlink(missing_ok=True)
            return {"id":entry["id"],"status":"Pending"}

    params = {"id":"eq."+report_id,"resident_id":"eq."+owner,"status":"eq.NeedsPhoto"} if report_id else {}
    old = None
    if report_id:
        rows = (await call(request,"GET",TABLE,params={**params,"select":"photo_path"})).json()
        if not rows:
            raise HTTPException(409,"correctionUnavailable")
        old = rows[0]["photo_path"]
        params["photo_path"] = "eq."+old
    await call(request,"POST",BUCKET+path,content=payload,headers={"Content-Type":"image/jpeg"})
    body = dict(fields, photo_path=path, photo_url="",status="Pending",review_note="")
    if not report_id:
        body["resident_id"] = owner
    try:
        rows = (await call(request,"PATCH" if report_id else "POST",TABLE,params=params,json=body,
                           headers={"Prefer":"return=representation"})).json()
        if not rows:
            raise HTTPException(409,"correctionUnavailable")
    except HTTPException:
        existing = (await call(request,"GET",TABLE,params={"photo_path":"eq."+path,"select":"id,status"})).json()
        if existing:
            return existing[0]
        await call(request,"DELETE",BUCKET+path)
        raise
    if old:
        await call(request,"DELETE",BUCKET+old)
    return {"id":rows[0]["id"],"status":"Pending"}


@router.post("/reports", status_code=201)
async def submit(request: Request, account: Resident, photo: Annotated[UploadFile,File()],
                 location: Annotated[str,Form(min_length=1,max_length=160)], category: Annotated[Category,Form()],
                 description: Annotated[str,Form(min_length=1,max_length=1000)]):
    allowed(account)
    if not location.strip() or not description.strip():
        raise HTTPException(422,"Enter a location and description")
    return await save_photo(request,account,await jpeg(photo),
                            dict(location=location.strip(),category=category,description=description.strip()))


@router.post("/resident/reports/{report_id}/photo")
async def correct(request: Request, account: Resident, report_id: UUID, photo: Annotated[UploadFile,File()]):
    allowed(account)
    return await save_photo(request,account,await jpeg(photo),{},str(report_id))


@router.patch("/reports/{report_id}/status", dependencies=[Depends(require_admin)])
async def update_status(request: Request, report_id: UUID, body: StatusUpdate):
    note = body.reason.strip()
    if body.status=="NeedsPhoto" and not note:
        raise HTTPException(422,"reasonRequired")
    changes = {"status":body.status,"review_note":note}
    if USE_SUPABASE:
        rows = (await call(request,"PATCH",TABLE,params={"id":"eq."+str(report_id)},json=changes,
                           headers={"Prefer":"return=representation"})).json()
        if rows:
            return {"id":rows[0]["id"],**changes}
    else:
        with local.LOCK:
            data = local._read_runtime()
            for row in data["reports"]:
                if row["id"]==str(report_id):
                    row.update(changes)
                    local._write_runtime(data)
                    return {"id":str(report_id),**changes}
    raise HTTPException(404,"Report not found")
