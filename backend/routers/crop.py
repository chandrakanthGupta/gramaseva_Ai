from fastapi import APIRouter, Form, UploadFile
from starlette.concurrency import run_in_threadpool
from models.inference import classify
from photos import image_from

router = APIRouter()


@router.post("/predict")
async def predict(file: UploadFile, crop: str = Form(..., min_length=1, pattern=r"\S")):
    image = await image_from(file)
    if crop in ("Chilli", "Other"):
        return {"status": "unsupported_crop"}
    result = await run_in_threadpool(classify, image)
    if result["disease"].split("___", 1)[0] != crop:
        return {"status": "crop_mismatch"}
    return result
