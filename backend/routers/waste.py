from io import BytesIO
from secrets import compare_digest
from typing import Annotated, Literal
from uuid import uuid4
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel
from config import ADMIN_KEY, SUPABASE_URL, USE_SUPABASE
from db import call
import local_store
from photos import image_from

router = APIRouter()
Category = Literal["garbage_dump", "drainage", "open_defecation", "water_stagnation", "other"]
Status = Literal["Pending", "Resolved"]
BUCKET = "report-photos"


class StatusUpdate(BaseModel):
    status: Status


def require_admin(x_admin_key: str = Header(default="")):
    if not ADMIN_KEY or not compare_digest(x_admin_key.encode(), ADMIN_KEY.encode()):
        raise HTTPException(403, "Invalid or missing admin key")


@router.post("/admin/login", dependencies=[Depends(require_admin)])
async def admin_login():
    return {"role": "panchayat_admin"}


@router.get("/admin/reports", dependencies=[Depends(require_admin)])
@router.get("/reports")
async def reports(
    request: Request,
    category: str | None = Query(default=None),
    status: str | None = Query(default=None),
    offset: Annotated[int, Query(ge=0)] = 0,
):
    if not USE_SUPABASE:
        return local_store.list_reports(category=category, status=status, offset=offset)

    params = {
        "select": "id,location,category,description,status,created_at,photo_path,photo_url",
        "order": "created_at.desc,id.desc",
        "limit": 20,
        "offset": offset,
    }
    if category and category != "all":
        params["category"] = f"eq.{category}"
    if status and status != "all":
        params["status"] = f"eq.{status}"

    rows = (await call(request, "GET", "/rest/v1/reports", params=params)).json()
    if rows:
        paths = [r["photo_path"] for r in rows if r.get("photo_path")]
        if paths:
            signed = (
                await call(
                    request,
                    "POST",
                    f"/storage/v1/object/sign/{BUCKET}",
                    json={"expiresIn": 3600, "paths": paths},
                )
            ).json()
            urls = {item["path"]: item.get("signedURL") for item in signed}
            for row in rows:
                path = row.pop("photo_path", None)
                url = urls.get(path)
                if url:
                    row["photo_url"] = SUPABASE_URL + "/storage/v1" + url
    return rows


@router.post("/reports", status_code=201)
async def submit(
    request: Request,
    photo: Annotated[UploadFile, File()],
    location: Annotated[str, Form(min_length=1, max_length=160)],
    category: Annotated[Category, Form()],
    description: Annotated[str, Form(min_length=1, max_length=1000)],
):
    if not location.strip() or not description.strip():
        raise HTTPException(422, "Enter a location and description")

    image = await image_from(photo)
    image.thumbnail((1440, 1440))
    buffer = BytesIO()
    image.save(buffer, "JPEG", quality=82)
    payload = buffer.getvalue()

    if not USE_SUPABASE:
        return local_store.save_report(
            payload, location.strip(), category, description.strip(), str(request.base_url)
        )

    path = f"{uuid4()}.jpg"
    await call(
        request,
        "POST",
        f"/storage/v1/object/{BUCKET}/{path}",
        content=payload,
        headers={"Content-Type": "image/jpeg"},
    )
    row = {
        "location": location.strip(),
        "category": category,
        "description": description.strip(),
        "photo_path": path,
        "photo_url": "",
    }
    try:
        result = await call(
            request,
            "POST",
            "/rest/v1/reports",
            json=row,
            headers={"Prefer": "return=representation"},
        )
    except HTTPException:
        existing = (
            await call(
                request,
                "GET",
                "/rest/v1/reports",
                params={"photo_path": f"eq.{path}", "select": "id,status"},
            )
        ).json()
        if existing:
            return existing[0]
        await call(request, "DELETE", f"/storage/v1/object/{BUCKET}/{path}")
        raise
    saved = result.json()[0]
    return {"id": saved["id"], "status": saved["status"]}


@router.patch("/reports/{report_id}/status", dependencies=[Depends(require_admin)])
async def update_status(
    request: Request,
    report_id: str,
    body: StatusUpdate,
):
    if not USE_SUPABASE:
        updated = local_store.update_report_status(report_id, body.status)
        if not updated:
            raise HTTPException(404, "Report not found")
        return updated

    rows = (
        await call(
            request,
            "PATCH",
            "/rest/v1/reports",
            params={"id": f"eq.{report_id}"},
            json={"status": body.status},
            headers={"Prefer": "return=representation"},
        )
    ).json()
    if not rows:
        raise HTTPException(404, "Report not found")
    return rows[0]
