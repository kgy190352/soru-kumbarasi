"""OCR katmani: EasyOCR (Turkce + Ingilizce).

ONEMLI: Reader ilk kullanimda model indirir ve RAM'e yukler; bu islem
dakikalar surebilir. Bu yuzden sunucu ACILISINDA warmup() ile onceden
yuklenir (bkz. main.py lifespan). Boylece /predict istekleri hizli
doner ve istemci tarafinda timeout yasanmaz.
"""

import logging
import threading
import time

from .settings import ENABLE_OCR

logger = logging.getLogger("sk.ocr")

_reader = None
_lock = threading.Lock()


def _get_reader():
    global _reader
    if not ENABLE_OCR:
        return None
    if _reader is None:
        with _lock:
            if _reader is None:
                import easyocr  # agir import, sadece gerektiginde

                t0 = time.time()
                logger.info("EasyOCR yukleniyor (ilk seferde model indirilir)...")
                _reader = easyocr.Reader(["tr", "en"], gpu=False, verbose=False)
                logger.info("EasyOCR hazir (%.1f sn)", time.time() - t0)
    return _reader


def warmup():
    """Sunucu acilisinda cagrilir; modeli onceden yukler."""
    if not ENABLE_OCR:
        logger.info("SK_ENABLE_OCR=0 -> EasyOCR yuklenmiyor (dusuk RAM modu).")
        return
    _get_reader()


def extract_text(image_bytes: bytes) -> str:
    """Gorsel byte'larindan okunan tum metni tek string olarak dondurur."""
    try:
        reader = _get_reader()
        if reader is None:
            return ""
        t0 = time.time()
        lines = reader.readtext(image_bytes, detail=0, paragraph=True)
        text = " ".join(line.strip() for line in lines if line and line.strip())
        logger.info("OCR bitti (%.2f sn) - %d karakter", time.time() - t0, len(text))
        return text
    except Exception:
        logger.exception("OCR sirasinda hata")
        return ""