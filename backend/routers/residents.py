"""Resident accounts for sanitation reporting. Only token digests are stored."""
import hashlib
import hmac
import time
from starlette.concurrency import run_in_threadpool
import secrets
from datetime import datetime, timedelta, timezone
from uuid import uuid4


from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field


from config import SERVICE_KEY, SUPABASE_URL, USE_SUPABASE
import httpx
from db import call
import local_store as local

router = APIRouter()
TABLE = "/rest/v1/residents"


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


class Reset(Credentials):
    code: str = Field(min_length=10, max_length=100)


def recovery_code(account, expiry):
    # Changing the password invalidates every previously issued recovery code.
    message = f"recovery:{account['id']}:{expiry}".encode()
    tag = hmac.digest(bytes.fromhex(account["password_hash"]), message, "sha256").hex()[:24]
    return f"{expiry}-{tag}"


def digest(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=32768, r=8, p=1,
                          maxmem=67108864, dklen=32).hex()


def new_session():
    token = secrets.token_urlsafe(32)
    return token, {"token_hash": hashlib.sha256(token.encode()).hexdigest(),
                   "expires_at": (datetime.now(timezone.utc)+timedelta(hours=12)).isoformat()}


@router.post("/resident/register", status_code=201)
async def register(request: Request, body: Credentials):
    username = body.username.lower()
    salt = secrets.token_hex(16)
    token, session = new_session()
    account = dict(id=str(uuid4()), username=username, salt=salt, suspended=False, reason="",
                   password_hash=await run_in_threadpool(digest, body.password, salt), **session)
    if USE_SUPABASE:
        await call(request, "POST", TABLE, json=account)
    else:
        with local.LOCK:
            data = local._read_runtime()
            accounts = data.setdefault("residents", [])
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


@router.post("/resident/email-session")
async def email_session(request: Request, authorization: str = Header(default="")):
    if not USE_SUPABASE:
        raise HTTPException(503, "apiError")
    scheme, _, access_token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not access_token:
        raise HTTPException(401, "loginRequired")
    try:
        response = await request.app.state.http.get(
            SUPABASE_URL + "/auth/v1/user",
            headers={"apikey": SERVICE_KEY, "Authorization": "Bearer " + access_token},
        )
    except httpx.HTTPError as exc:
        raise HTTPException(502, "apiError") from exc
    if response.status_code in (401, 403):
        raise HTTPException(401, "loginRequired")
    if not response.is_success:
        raise HTTPException(502, "apiError")
    user = response.json()
    if not user.get("email_confirmed_at"):
        raise HTTPException(401, "loginRequired")
    owner = user["id"]
    await call(request, "POST", TABLE, params={"on_conflict": "id"},
               headers={"Prefer": "resolution=ignore-duplicates"},
               json={"id": owner, "username": "email_" + owner.replace("-", "")})
    token, session = new_session()
    if not await update(request, "id", owner, session):
        raise HTTPException(502, "apiError")
    return {"token": token}


@router.post("/resident/reset")
async def reset(request: Request, body: Reset):
    account = await find(request, "username", body.username.lower())
    expiry = body.code.partition("-")[0]
    if (not account or not account.get("password_hash") or not expiry.isascii() or not expiry.isdigit()
            or int(expiry) <= time.time() or not hmac.compare_digest(
                recovery_code(account, expiry).encode(), body.code.encode())):
        raise HTTPException(401, "invalidRecovery")
    salt = secrets.token_hex(16)
    token, session = new_session()
    changes = dict(salt=salt, password_hash=await run_in_threadpool(digest,body.password,salt), **session)
    if not await update(request, "salt", account["salt"], changes):
        raise HTTPException(401, "invalidRecovery")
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
