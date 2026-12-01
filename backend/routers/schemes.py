from typing import Annotated
from fastapi import APIRouter, Query, Request
from config import USE_SUPABASE
from db import call
import local_store

router = APIRouter()
FilterText = Annotated[str, Query(min_length=1, max_length=80, pattern=r"^[a-zA-Z][a-zA-Z &-]*$")]


@router.get("/schemes")
async def schemes(
    request: Request,
    age: Annotated[int, Query(ge=0, le=125)],
    gender: FilterText,
    occupation: FilterText,
    income: Annotated[int, Query(ge=0, le=10**12)],
    state: FilterText,
):
    if not USE_SUPABASE:
        return local_store.filter_schemes(age, gender, occupation, income, state)

    state_clean = state.strip()
    params = [
        ("select", "*"),
        ("min_age", f"lte.{age}"),
        ("max_age", f"gte.{age}"),
        ("or", f"(max_income.is.null,max_income.gte.{income})"),
        ("gender", f'in.(all,"{gender.strip().lower()}")'),
        ("occupation", f'in.(all,"{occupation.strip().lower()}")'),
        ("state", f'in.(all,"All India","{state_clean}")'),
        ("order", "name_en.asc"),
    ]
    return (await call(request, "GET", "/rest/v1/schemes", params=params)).json()
