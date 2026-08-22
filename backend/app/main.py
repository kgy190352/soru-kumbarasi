"""Soru Kumbarasi AI Backend - FastAPI.

Endpointler:
  GET  /health              - sunucu ayakta mi + modeller hazir mi
  POST /api/v1/predict      - fotograf -> OCR -> sinir agi -> ders/konu tahmini
  POST /api/v1/feedback     - ogrencinin dogruladigi etiket -> egitim verisine ekle
  POST /api/v1/retrain      - biriken gercek verilerle modeli yeniden egit
"""

import json
import logging
import os
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .classifier import get_classifier
from .ocr import extract_text, warmup as ocr_warmup
from .schemas import FeedbackIn, FeedbackOut, PredictOut, PredictTextIn
from .db import init_db
from .settings import ALLOWED_ORIGINS, ENABLE_OCR, ensure_dirs
from .social import router as social_router
from .training import FEEDBACK_PATH, train

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s: %(message)s")
logger = logging.getLogger("sk.api")

_ready = {"ocr": False, "model": False}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Agir modelleri ISTEK ANINDA degil, ACILISTA yukle.

    Aksi halde ilk /predict istegi dakikalarca surer ve istemci
    (curl / React Native fetch) timeout'a duserek BOS yanit alir -
    sunucu isi bitirip 200 loglasa bile."""
    t0 = time.time()
    ensure_dirs()
    init_db()
    logger.info("Sosyal veritabani hazir.")
    logger.info("Modeller onceden yukleniyor, lutfen bekle...")
    try:
        get_classifier()
        _ready["model"] = True
        logger.info("Siniflandirici hazir.")
    except Exception:
        logger.exception("Siniflandirici yuklenemedi")
    try:
        ocr_warmup()
        _ready["ocr"] = True
    except Exception:
        logger.exception("EasyOCR yuklenemedi")
    logger.info("HAZIR - toplam %.1f sn. Artik istek gonderebilirsin.", time.time() - t0)
    yield


app = FastAPI(title="Soru Kumbarasi AI", version="1.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(social_router)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "ocr_enabled": ENABLE_OCR,
        "ocr_ready": _ready["ocr"],
        "model_ready": _ready["model"],
    }


@app.post("/api/v1/predict", response_model=PredictOut)
async def predict(file: UploadFile = File(...)):
    """Her durumda GECERLI JSON doner; hata olsa bile bos govde birakmaz."""
    try:
        image_bytes = await file.read()
        logger.info("Gorsel alindi: %s (%d bayt)", file.filename, len(image_bytes))
        if not image_bytes:
            return JSONResponse(
                status_code=400,
                content={"ocr_text": "", "predictions": [], "error": "Bos dosya"},
            )
        text = extract_text(image_bytes)
        if not text:
            logger.warning("OCR metin cikaramadi.")
            return {"ocr_text": "", "predictions": []}
        predictions = get_classifier().predict(text, top_k=3)
        logger.info("Tahmin: %s", predictions[0] if predictions else "-")
        return {"ocr_text": text, "predictions": predictions}
    except Exception as exc:
        logger.exception("predict hatasi")
        return JSONResponse(
            status_code=500,
            content={"ocr_text": "", "predictions": [], "error": str(exc)},
        )


@app.post("/api/v1/predict-text", response_model=PredictOut)
def predict_text(payload: PredictTextIn):
    """OCR'i atlayip dogrudan metinle tahmin - hizli test/hata ayiklama icin."""
    if not payload.text.strip():
        return {"ocr_text": "", "predictions": []}
    return {
        "ocr_text": payload.text,
        "predictions": get_classifier().predict(payload.text, top_k=3),
    }


@app.post("/api/v1/feedback", response_model=FeedbackOut)
def feedback(payload: FeedbackIn):
    os.makedirs(os.path.dirname(FEEDBACK_PATH), exist_ok=True)
    with open(FEEDBACK_PATH, "a", encoding="utf-8") as f:
        f.write(json.dumps(payload.model_dump(), ensure_ascii=False) + "\n")
    with open(FEEDBACK_PATH, encoding="utf-8") as f:
        total = sum(1 for _ in f)
    return {"status": "ok", "total_samples": total}


@app.post("/api/v1/retrain")
def retrain():
    n_classes, n_samples = train()
    get_classifier().reload()
    return {"status": "ok", "classes": n_classes, "samples": n_samples}