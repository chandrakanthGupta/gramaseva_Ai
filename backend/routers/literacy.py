import json
from functools import lru_cache
from typing import Literal
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field
from config import DATA_DIR, USE_SUPABASE
from db import call
import local_store

router = APIRouter()
QUIZ_FILE = DATA_DIR / "quiz_data.json"


class ScoreInput(BaseModel):
    game: Literal["phishing", "otp"]
    score: int = Field(ge=0, le=10)


@lru_cache(maxsize=1)
def _quiz_data() -> dict:
    return json.loads(QUIZ_FILE.read_text(encoding="utf-8"))


@router.get("/quiz-data")
async def quiz_data():
    return _quiz_data()


@router.get("/scores")
async def get_scores(request: Request, game: str | None = None):
    if not USE_SUPABASE:
        return local_store.list_scores(game=game)
    params = {"select": "id,game,score,created_at", "order": "created_at.desc", "limit": 20}
    if game:
        params["game"] = f"eq.{game}"
    return (await call(request, "GET", "/rest/v1/scores", params=params)).json()


@router.post("/scores", status_code=201)
async def post_score(request: Request, body: ScoreInput):
    if not USE_SUPABASE:
        return local_store.save_score(body.game, body.score)
    rows = (
        await call(
            request,
            "POST",
            "/rest/v1/scores",
            json={"game": body.game, "score": body.score},
            headers={"Prefer": "return=representation"},
        )
    ).json()
    return rows[0]
