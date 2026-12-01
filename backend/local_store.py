"""Local JSON & file fallback store used when Supabase credentials are not configured."""
import json
from datetime import datetime, timezone
from threading import Lock
from uuid import uuid4
from config import DATA_DIR, UPLOADS_DIR

LOCK = Lock()
RUNTIME_FILE = DATA_DIR / "local_runtime.json"
SCHEMES_FILE = DATA_DIR / "schemes_seed.json"

DEFAULT_RUNTIME = {"reports": [], "scores": []}


def _read_runtime() -> dict:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not RUNTIME_FILE.is_file():
        _write_runtime(DEFAULT_RUNTIME)
        return json.loads(json.dumps(DEFAULT_RUNTIME))
    return json.loads(RUNTIME_FILE.read_text(encoding="utf-8"))


def _write_runtime(data: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    temporary = RUNTIME_FILE.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(RUNTIME_FILE)


def filter_schemes(age: int, gender: str, occupation: str, income: int, state: str) -> list[dict]:
    schemes = json.loads(SCHEMES_FILE.read_text(encoding="utf-8"))
    g = gender.strip().lower()
    occ = occupation.strip().lower()
    st = state.strip().lower()
    matches = []
    for row in schemes:
        if not (row["min_age"] <= age <= row["max_age"]):
            continue
        if row["max_income"] is not None and income > row["max_income"]:
            continue
        if row["gender"].lower() not in ("all", g):
            continue
        if row["occupation"].lower() not in ("all", occ):
            continue
        row_state = row["state"].lower()
        if row_state not in ("all", "all india", st):
            continue
        matches.append(row)
    matches.sort(key=lambda item: item["name_en"])
    return matches


def list_reports(category: str | None = None, status: str | None = None, offset: int = 0) -> list[dict]:
    with LOCK:
        rows = list(_read_runtime()["reports"])
    if category and category != "all":
        rows = [r for r in rows if r["category"] == category]
    if status and status != "all":
        rows = [r for r in rows if r["status"] == status]
    rows.sort(key=lambda r: (r["created_at"], r["id"]), reverse=True)
    return rows[offset : offset + 20]


def save_report(image_bytes: bytes, location: str, category: str, description: str, base_url: str) -> dict:
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid4()}.jpg"
    (UPLOADS_DIR / filename).write_bytes(image_bytes)
    entry = {
        "id": str(uuid4()),
        "category": category,
        "description": description,
        "photo_path": filename,
        "photo_url": f"{base_url.rstrip('/')}/uploads/{filename}",
        "location": location,
        "status": "Pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    with LOCK:
        data = _read_runtime()
        data["reports"].append(entry)
        _write_runtime(data)
    return {"id": entry["id"], "status": entry["status"], "photo_url": entry["photo_url"]}


def update_report_status(report_id: str, status: str) -> dict | None:
    with LOCK:
        data = _read_runtime()
        for row in data["reports"]:
            if row["id"] == report_id:
                row["status"] = status
                _write_runtime(data)
                return row
    return None


def save_score(game: str, score: int) -> dict:
    entry = {
        "id": str(uuid4()),
        "game": game,
        "score": score,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    with LOCK:
        data = _read_runtime()
        data["scores"].append(entry)
        _write_runtime(data)
    return entry


def list_scores(game: str | None = None) -> list[dict]:
    with LOCK:
        rows = list(_read_runtime()["scores"])
    if game:
        rows = [r for r in rows if r["game"] == game]
    rows.sort(key=lambda r: r["created_at"], reverse=True)
    return rows[:20]
