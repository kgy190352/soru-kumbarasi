# syntax=docker/dockerfile:1
FROM python:3.12-slim

# ---------------------------------------------------------------
# BOYUT NOTU: torch'un varsayilan wheel'i CUDA suruculeri icerir
# (~2.5 GB) ve sunucuda GPU olmadigi icin tamamen gereksizdir.
# CPU-only index'ten kurunca imaj ~700 MB'a duser.
#
# INSTALL_OCR=0 ile derlersen EasyOCR hic kurulmaz; imaj ~400 MB
# olur ve 512 MB RAM'li ucuz/ucretsiz katmanlarda calisir.
# Bu modda sosyal ozellikler + metinden konu tahmini calisir,
# sadece fotograftan okuma devre disi kalir.
# ---------------------------------------------------------------
ARG INSTALL_OCR=1

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    SK_DATA_DIR=/data

WORKDIR /app

# EasyOCR/OpenCV icin gereken minimum sistem kutuphaneleri
RUN apt-get update && apt-get install -y --no-install-recommends \
        libglib2.0-0 libgl1 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# 1) Once CPU-only torch (buyuk katman, nadiren degisir -> cache dostu)
RUN pip install --no-cache-dir \
        --index-url https://download.pytorch.org/whl/cpu \
        torch torchvision

# 2) Geri kalan bagimliliklar
COPY requirements.txt .
RUN if [ "$INSTALL_OCR" = "1" ]; then \
        pip install --no-cache-dir -r requirements.txt ; \
    else \
        grep -v -i -E '^(easyocr|torch)' requirements.txt > /tmp/req-light.txt && \
        pip install --no-cache-dir -r /tmp/req-light.txt ; \
    fi

COPY . .

# 3) Modeli DERLEME aninda egit: ilk istek beklemesin
RUN python train.py

# 4) EasyOCR agirliklarini da imaja goem (calisma aninda indirme yok)
RUN if [ "$INSTALL_OCR" = "1" ]; then \
        python -c "import easyocr; easyocr.Reader(['tr','en'], gpu=False, verbose=False)" ; \
    fi

# Kalici disk buraya baglanir (SQLite + egitim verisi)
VOLUME ["/data"]
EXPOSE 8000

# PORT ortam degiskeni varsa onu kullan (Render/Railway otomatik verir)
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]