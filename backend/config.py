import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
USE_SUPABASE = bool(SUPABASE_URL and SERVICE_KEY)
ADMIN_KEY = os.getenv("ADMIN_KEY", "")
MODEL_DIR = ROOT / os.getenv("MODEL_DIR", "models")
DATA_DIR = ROOT / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
ORIGINS = [
    x.strip()
    for x in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if x.strip()
]
