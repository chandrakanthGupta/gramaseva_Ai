"""Bake the portal's Telugu narrations. Run from the repo root with Piper and soundfile."""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import soundfile as sf
from piper import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
from models.inference import _treatment_for
from routers.speech import VOICE_PATH, normalize_text


def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf8"))


def narrations():
    t = read("frontend/src/i18n/te.json")
    home, waste, digital, crop = (t[k] for k in ("home", "waste", "digital", "crop"))
    yield " ".join(home[k] for k in ("heroA", "heroB", "intro"))
    yield ". ".join([waste["tipsIntro"], *[waste["tip"+k+"Title"]+". "+waste["tip"+k+"Body"] for k in ("Wet","Dry","Hazard")],waste["tipCompostTitle"],*waste["tipCompostSteps"]])
    for r in read("backend/data/schemes_seed.json"):
        yield ". ".join([r["name_te"], *[t["scheme"][label]+": "+r[field+"_te"] for label,field in (("eligibility","eligibility"),("benefits","benefits"),("documents","documents"),("howToApply","how_to_apply"))]])
    for group,rows in read("backend/data/quiz_data.json").items():
        for r in rows:
            for k in (("message_te","explanation_te") if group=="phishing" else ("prompt_te","tip_te")):
                yield r[k]
    for score in range(11):
        badge = digital["badgeGold" if score>=8 else "badgeSilver" if score>=5 else "badgeBronze"]
        yield f"{digital['quizComplete']} {digital['scoreLabel']} {score} {digital['of']} 10. {badge}"
    yield crop['lowConfidence']+". "+crop['retake']
    yield crop['demoNext']
    for disease,name in crop["diseases"].items():
        advice = _treatment_for(disease)[1]
        action = crop['healthyNext' if 'healthy' in disease.lower() else 'watch']
        yield ". ".join([name, advice, action, crop["riskNote"]])


if __name__ == "__main__":
    voice = PiperVoice.load(VOICE_PATH)
    folder = ROOT / "frontend/public/te-audio"
    folder.mkdir(exist_ok=True)
    manifest = {}
    for text in dict.fromkeys(narrations()):
        name = hashlib.sha256(text.encode()).hexdigest()[:20]+".mp3"
        dest = folder / name
        if not dest.exists():
            parts = [s.audio_int16_bytes for s in voice.synthesize(normalize_text(text),syn_config=SynthesisConfig(length_scale=1.0))]
            rate = voice.config.sample_rate
            samples = np.frombuffer(bytes(2*int(rate*.20)).join(parts),dtype=np.int16)
            if not len(samples): raise ValueError("Empty speech")
            sf.write(dest,samples,rate,format="MP3")
        manifest[text] = "/te-audio/"+name
    (ROOT/"frontend/src/i18n/te-audio.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf8")
    print(f"Prepared {len(manifest)} recordings")
