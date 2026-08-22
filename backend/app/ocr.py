"""OCR katmani: EasyOCR (Turkce + Ingilizce)."""

import io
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
                import easyocr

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


# Telefon kameralari 4000x3000 cekiyor. Bu boyut OCR sirasinda yuzlerce
# MB bellek tuketiyor ve sunucuyu oldururuyor (502 hatasi). Uzun kenari
# bu degere indirmek bellegi ~10 kat azaltiyor; soru fotograflarinda
# metin okunabilirligi pratikte hic degismiyor.
MAX_EDGE = 1600


def _downscale(image_bytes: bytes) -> bytes:
    """Gorseli OCR icin makul boyuta indirir. Basarisiz olursa
    orijinali dondurur - kucultme asla akisi kirmamali."""
    try:
        from PIL import Image

        img = Image.open(io.BytesIO(image_bytes))
        img = img.convert("RGB")
        w, h = img.size
        longest = max(w, h)
        if longest <= MAX_EDGE:
            return image_bytes
        scale = MAX_EDGE / float(longest)
        new_size = (max(1, int(w * scale)), max(1, int(h * scale)))
        img = img.resize(new_size, Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=88)
        out = buf.getvalue()
        logger.info(
            "Gorsel kucultuldu: %dx%d -> %dx%d (%d KB -> %d KB)",
            w, h, new_size[0], new_size[1], len(image_bytes) // 1024, len(out) // 1024,
        )
        return out
    except Exception:
        logger.exception("Kucultme basarisiz, orijinal kullaniliyor")
        return image_bytes


def extract_text(image_bytes: bytes) -> str:
    """Gorsel byte'larindan okunan tum metni tek string olarak dondurur."""
    try:
        reader = _get_reader()
        if reader is None:
            return ""
        image_bytes = _downscale(image_bytes)
        t0 = time.time()
        lines = reader.readtext(image_bytes, detail=0, paragraph=True)
        text = " ".join(line.strip() for line in lines if line and line.strip())
        logger.info("OCR bitti (%.2f sn) - %d karakter", time.time() - t0, len(text))
        return text
    except Exception:
        logger.exception("OCR sirasinda hata")
        return ""
