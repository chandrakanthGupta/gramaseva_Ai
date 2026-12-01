from fastapi import APIRouter, UploadFile
from starlette.concurrency import run_in_threadpool
from models.inference import classify
from photos import image_from

router = APIRouter()


@router.post("/predict")
async def predict(file: UploadFile):
    image = await image_from(file)
    return await run_in_threadpool(classify, image)
