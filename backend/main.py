from contextlib import asynccontextmanager
import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from config import ORIGINS, ROOT, UPLOADS_DIR, USE_SUPABASE
from routers import crop, literacy, schemes, speech, waste, residents


@asynccontextmanager
async def lifespan(app):
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient(timeout=20) as client:
        app.state.http = client
        yield


app = FastAPI(title="Smart Grama Seva Portal", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "X-Admin-Key", "Authorization"],
)

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

for module in (schemes, crop, waste, literacy, speech, residents):
    app.include_router(module.router)


@app.get("/health")
def health():
    return {"status": "ok", "mode": "supabase" if USE_SUPABASE else "local"}


frontend = ROOT.parent / "frontend" / "dist"
if (frontend / "index.html").is_file():
    app.mount("/", StaticFiles(directory=frontend, html=True), name="portal")
