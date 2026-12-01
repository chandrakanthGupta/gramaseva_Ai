import httpx
from fastapi import HTTPException, Request
from config import SERVICE_KEY, SUPABASE_URL


async def call(request: Request, method: str, path: str, **kwargs):
    if not SUPABASE_URL or not SERVICE_KEY:
        raise HTTPException(503, "Supabase is not configured")
    headers = {"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}"}
    headers.update(kwargs.pop("headers", {}))
    try:
        response = await request.app.state.http.request(
            method, SUPABASE_URL + path, headers=headers, **kwargs
        )
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(502, "Database or photo storage unavailable") from exc
    return response
