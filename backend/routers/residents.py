"""Resident accounts for sanitation reporting. Only token digests are stored."""
import hashlib
import hmac
import time
from starlette.concurrency import run_in_threadpool
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID
import httpx

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field


from config import USE_SUPABASE, SUPABASE_URL, SERVICE_KEY
from db import call
import local_store as local

router = APIRouter()
TABLE = "/rest/v1/residents"


class Phone(BaseModel):
    phone: str = Field(pattern=r"^\+[1-9][0-9]{7,14}$")


class Verification(Phone):
    code: str = Field(pattern=r"^[0-9]{6}$")


async def provider(request, path, payload):
    if not SUPABASE_URL or not SERVICE_KEY:
        raise HTTPException(503, "smsUnavailable")
    try:
        response = await request.app.state.http.post(
            SUPABASE_URL + "/auth/v1/" + path, headers={"apikey": SERVICE_KEY}, json=payload
        )
    except httpx.RequestError as exc:
        raise HTTPException(503, "smsUnavailable") from exc
    if response.status_code == 429:
        raise HTTPException(429, "smsWait")
    if not response.is_success:
        raise HTTPException(400 if path == "verify" else 503,
                            "invalidOtp" if path == "verify" else "smsUnavailable")
    return response.json()


@router.post("/resident/otp")
async def send_otp(request: Request, body: Phone):
    await provider(request, "otp", {"phone": body.phone, "channel": "sms", "create_user": True})
    return {"sent": True}


async def find(request, field, value):
    if USE_SUPABASE:
        rows = (await call(request, "GET", TABLE, params={field: "eq."+value, "limit": 1})).json()
        return rows[0] if rows else None
    with local.LOCK:
        return next((a for a in local._read_runtime().get("residents", []) if a.get(field) == value), None)


async def update(request, field, value, changes):
    if USE_SUPABASE:
        return bool((await call(request, "PATCH", TABLE, params={field: "eq."+value},
                    json=changes, headers={"Prefer":"return=representation"})).json())
    with local.LOCK:
        data = local._read_runtime()
        for account in data.get("residents", []):
            if account.get(field) == value:
                account.update(changes)
                local._write_runtime(data)
                return True
    return False


class Name(BaseModel):
    username: str = Field(pattern=r"^[a-zA-Z0-9_]{3,40}$")


class Credentials(Name):
    password: str = Field(min_length=8, max_length=128)


class Registration(Credentials):
    ticket: str = Field(max_length=220)


class Reset(Credentials):
    code: str = Field(pattern=r"^[0-9]{6}$")


async def verified_id(request, body):
    result = await provider(request, "verify", {"phone": body.phone, "token": body.code, "type": "sms"})
    identity = result.get("user") or {}
    if (not result.get("access_token") or not identity.get("phone_confirmed_at")
            or str(identity.get("phone", "")).lstrip("+") != body.phone[1:]):
        raise HTTPException(401, "invalidOtp")
    try:
        uid = str(UUID(identity["id"]))
    except (KeyError, ValueError, TypeError):
        raise HTTPException(401, "invalidOtp")
    return uid


def proof(payload):
    return hmac.digest(SERVICE_KEY.encode(), ("resident-registration:"+payload).encode(), "sha256").hex()


@router.post("/resident/verify")
async def verify_registration(request: Request, body: Verification):
    uid = await verified_id(request, body)
    payload = f"{uid}:{body.phone}:{int(time.time())+600}"
    return {"ticket": payload + ":" + proof(payload)}


def digest(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=32768, r=8, p=1,
                          maxmem=67108864, dklen=32).hex()


def new_session():
    token = secrets.token_urlsafe(32)
    return token, {"token_hash": hashlib.sha256(token.encode()).hexdigest(),
                   "expires_at": (datetime.now(timezone.utc)+timedelta(hours=12)).isoformat()}


@router.post("/resident/register", status_code=201)
async def register(request: Request, body: Registration):
    try:
        uid, phone, expiry, signature = body.ticket.split(":")
        if (not SERVICE_KEY or not hmac.compare_digest(signature, proof(body.ticket.rsplit(":",1)[0]))
                or int(expiry) <= time.time()):
            raise ValueError()
    except (ValueError, TypeError):
        raise HTTPException(401, "invalidOtp")
    username = body.username.lower()
    salt = secrets.token_hex(16)
    token, session = new_session()
    account = dict(id=uid, phone=phone, username=username, salt=salt, suspended=False, reason="",
                   password_hash=await run_in_threadpool(digest, body.password, salt), **session)
    if USE_SUPABASE:
        if await find(request, "id", uid):
            raise HTTPException(409, "phoneRegistered")
        await call(request, "POST", TABLE, json=account)
    else:
        with local.LOCK:
            data = local._read_runtime()
            accounts = data.setdefault("residents", [])
            if any(a["id"] == uid or a.get("phone") == phone for a in accounts):
                raise HTTPException(409, "phoneRegistered")
            if any(a["username"] == username for a in accounts):
                raise HTTPException(409, "usernameTaken")
            accounts.append(account)
            local._write_runtime(data)
    return {"token": token}


@router.post("/resident/login")
async def login(request: Request, body: Credentials):
    account = await find(request, "username", body.username.lower())
    salt = (account or {}).get("salt") or "00"*16
    candidate = await run_in_threadpool(digest, body.password, salt)
    if not account or not hmac.compare_digest(candidate, account.get("password_hash") or ""):
        raise HTTPException(401, "invalidLogin")
    token, session = new_session()
    # A concurrent password reset invalidates the old password and this login attempt.
    if not await update(request, "salt", salt, session):
        raise HTTPException(401, "invalidLogin")
    return {"token": token}


@router.post("/resident/forgot")
async def forgot(request: Request, body: Name):
    account = await find(request, "username", body.username.lower())
    if account and account.get("phone"):
        await provider(request, "otp", {"phone":account["phone"], "channel":"sms", "create_user":False})
    return {"sent": True}


@router.post("/resident/reset")
async def reset(request: Request, body: Reset):
    account = await find(request, "username", body.username.lower())
    if not account or not account.get("phone"):
        raise HTTPException(401, "invalidOtp")
    uid = await verified_id(request, Verification(phone=account["phone"],code=body.code))
    if uid != account["id"]:
        raise HTTPException(401, "invalidOtp")
    salt = secrets.token_hex(16)
    token, session = new_session()
    await update(request, "id", uid, dict(salt=salt,
                 password_hash=await run_in_threadpool(digest,body.password,salt), **session))
    return {"token": token}


async def current(request: Request, authorization: str = Header(default="")):
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "loginRequired")
    account = await find(request, "token_hash", hashlib.sha256(token.encode()).hexdigest())
    if not account or datetime.fromisoformat(account["expires_at"]) <= datetime.now(timezone.utc):
        raise HTTPException(401, "loginRequired")
    return account


@router.post("/resident/logout")
async def logout(request: Request, authorization: str = Header(default="")):
    account = await current(request, authorization)
    await update(request, "token_hash", account["token_hash"], {"token_hash": None, "expires_at": None})
    return {"ok": True}
