import io
import re
import wave
from functools import lru_cache
from pathlib import Path
from threading import Lock
from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

router = APIRouter()
engine_lock = Lock()
VOICE_PATH = Path(__file__).resolve().parents[1] / "models/telugu/te_IN-padmavathi-medium.onnx"
LENGTH_SCALE = {"regular": 1.0, "gentle": 1.22, "slow": 1.45}
PRONUNCIATIONS = {"UPI": "యూ పీ ఐ", "PIN": "పిన్", "OTP": "ఓ టీ పీ",
                  "SMS": "ఎస్ ఎమ్ ఎస్", "CVV": "సీ వీ వీ", "QR": "క్యూ ఆర్"}


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    pace: Literal["regular", "gentle", "slow"] = "gentle"


@lru_cache(maxsize=1)
def load_voice():
    from piper import PiperVoice

    return PiperVoice.load(VOICE_PATH)


def normalize_text(source):
    text = re.sub(r"₹\s*([0-9,]+)", r"\1 రూపాయలు", source)
    text = re.sub(r"(?<![A-Za-z])(?:UPI|PIN|OTP|SMS|CVV|QR)(?![A-Za-z])",
                  lambda m: PRONUNCIATIONS[m.group().upper()], text, flags=re.I)
    return text


@router.post("/speech/telugu")
def speak_telugu(body: SpeechRequest):
    text = normalize_text(body.text)
    if not text.strip():
        raise HTTPException(422, "Text is empty")
    data = io.BytesIO()
    with engine_lock:
        try:
            from piper import SynthesisConfig

            voice = load_voice()
            settings = SynthesisConfig(length_scale=LENGTH_SCALE[body.pace])
            rate = voice.config.sample_rate
            with wave.open(data, "wb") as wav:
                wav.setparams((1, 2, rate, 0, "NONE", "NONE"))
                for i, chunk in enumerate(voice.synthesize(text, syn_config=settings)):
                    if i:
                        wav.writeframes(bytes(2 * int(rate * 0.32)))
                    wav.writeframes(chunk.audio_int16_bytes)
                if not wav.getnframes():
                    raise RuntimeError("Empty narration")
        except Exception as exc:
            raise HTTPException(503, "Telugu narration unavailable") from exc
    return Response(data.getvalue(), media_type="audio/wav", headers={"Cache-Control": "no-store"})
