"""Ortam degiskeni tabanli yapilandirma (12-factor).

Yerelde hicbir sey ayarlamana gerek yok; varsayilanlar gelistirme
icin dogru. Sunucuda ise:

  SK_DATA_DIR        Yazilabilir kalici dizin (SQLite + egitim verisi).
                     Fly.io/Render'da MUTLAKA kalici disk yolu ver,
                     yoksa her dagitimda veriler silinir.
  SK_ENABLE_OCR      "0" -> EasyOCR hic yuklenmez (dusuk RAM'li
                     sunucularda sosyal + metin tahmini calismaya
                     devam eder, sadece fotograf okuma kapanir).
  SK_ALLOWED_ORIGINS Virgulle ayrilmis izinli origin listesi.
  PORT               Sunucu portu (Render/Railway bunu otomatik verir).
"""

import os

APP_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.dirname(APP_DIR)

# Kodla birlikte gelen, salt-okunur veri (topics.json burada durur).
PKG_DATA_DIR = os.path.join(APP_DIR, "data")

# Calisma aninda YAZILAN veri (social.db, training_data.jsonl).
RUNTIME_DIR = os.environ.get("SK_DATA_DIR", PKG_DATA_DIR)

# Egitilmis model dosyalari.
MODEL_DIR = os.environ.get("SK_MODEL_DIR", os.path.join(BACKEND_DIR, "models"))


def _flag(name: str, default: str = "1") -> bool:
    return os.environ.get(name, default).strip().lower() not in ("0", "false", "no", "")


ENABLE_OCR = _flag("SK_ENABLE_OCR")

ALLOWED_ORIGINS = [
    o.strip() for o in os.environ.get("SK_ALLOWED_ORIGINS", "*").split(",") if o.strip()
]

PORT = int(os.environ.get("PORT", "8000"))


def ensure_dirs():
    os.makedirs(RUNTIME_DIR, exist_ok=True)
    os.makedirs(MODEL_DIR, exist_ok=True)