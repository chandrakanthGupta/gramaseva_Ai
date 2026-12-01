import json
from functools import lru_cache
from threading import Lock
import numpy as np
from fastapi import HTTPException
from config import DATA_DIR, MODEL_DIR

LOCK = Lock()
TREATMENTS_FILE = DATA_DIR / "treatments.json"

FALLBACK_CARE = {
    "healthy": (
        "Leaf appears healthy. Keep watering near the root zone and inspect weekly.",
        "ఆకు ఆరోగ్యంగా కనిపిస్తోంది. వేర్ల దగ్గర నీరు పోస్తూ వారానికోసారి పరిశీలించండి.",
    ),
    "virus": (
        "Inspect nearby plants, control insect vectors with yellow sticky traps, and consult an agricultural officer.",
        "చుట్టుపక్కల మొక్కలను చూడండి. పురుగుల నియంత్రణకు పసుపు జిగురు అట్టలు వాడి వ్యవసాయ అధికారిని సంప్రదించండి.",
    ),
    "mite": (
        "Check leaf undersides for mites or webbing and ask a local crop adviser about suitable neem or miticide spray.",
        "ఆకుల అడుగుభాగంలో నల్లులు ఉన్నాయేమో చూడండి. నివారణకు వ్యవసాయ అధికారిని సంప్రదించండి.",
    ),
    "spot": (
        "Remove heavily spotted lower leaves, water at the soil line, clean tools, and consult a local crop adviser.",
        "మచ్చలున్న కింది ఆకులను తొలగించి వేర్ల వద్ద నీరు పోయండి. వ్యవసాయ అధికారిని సంప్రదించండి.",
    ),
}


@lru_cache(maxsize=1)
def load_treatments() -> dict:
    if TREATMENTS_FILE.is_file():
        return json.loads(TREATMENTS_FILE.read_text(encoding="utf-8"))
    return {}


@lru_cache(maxsize=1)
def load_model():
    try:
        from ai_edge_litert.interpreter import Interpreter
    except ImportError:
        try:
            from tensorflow.lite.python.interpreter import Interpreter
        except ImportError as exc:
            raise RuntimeError("Install the LiteRT runtime") from exc
    labels = json.loads((MODEL_DIR / "labels.json").read_text(encoding="utf-8"))
    interpreter = Interpreter(model_path=str(MODEL_DIR / "model.tflite"), num_threads=2)
    interpreter.allocate_tensors()
    return interpreter, labels


def _treatment_for(disease: str) -> tuple[str, str]:
    treatments = load_treatments()
    if disease in treatments:
        item = treatments[disease]
        return item["treatment_en"], item["treatment_te"]
    label = disease.lower()
    kind = (
        "healthy"
        if "healthy" in label
        else "virus"
        if "virus" in label
        else "mite"
        if "mite" in label
        else "spot"
    )
    return FALLBACK_CARE[kind]


def classify(image) -> dict:
    if not (MODEL_DIR / "model.tflite").is_file():
        disease = "Tomato___Early_blight"
        en, te = _treatment_for(disease)
        return {
            "disease": disease,
            "confidence": 0.84,
            "treatment_en": en,
            "treatment_te": te,
            "mock": True,
        }
    try:
        with LOCK:
            net, labels = load_model()
            inp = net.get_input_details()[0]
            _, height, width, _ = inp["shape"]
            # Training embeds MobileNetV2 rescaling; input is float RGB [0, 255] at 224x224.
            pixels = np.asarray(image.resize((int(width), int(height)), 2), dtype=np.float32)
            net.set_tensor(inp["index"], pixels[None])
            net.invoke()
            scores = net.get_tensor(net.get_output_details()[0]["index"])[0]
            if len(scores) != len(labels) or not np.isfinite(scores).all():
                raise ValueError("Invalid model output or label map")
            best = int(np.argmax(scores))
            name, confidence = labels[best], float(scores[best])
    except Exception as exc:
        raise HTTPException(503, "Model or label map could not be loaded or used") from exc

    en, te = _treatment_for(name)
    return {
        "disease": name,
        "confidence": confidence,
        "treatment_en": en,
        "treatment_te": te,
        "mock": False,
    }
