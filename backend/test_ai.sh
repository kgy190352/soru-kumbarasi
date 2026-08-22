#!/usr/bin/env bash
# Kullanim:  bash test_ai.sh ~/Desktop/test_soru.png
# Sunucuyu test eder. Yanit JSON degilse HAM govdeyi ve HTTP kodunu basar.
set -u
API="${API:-http://localhost:8000}"
IMG="${1:-}"
OUT="$(mktemp)"

pretty() {
  # Turkce karakterleri bozmadan yazdir; eski Python'da duz moda duser.
  python3 -m json.tool --no-ensure-ascii <"$1" 2>/dev/null \
    || python3 -m json.tool <"$1" 2>/dev/null \
    || cat "$1"
}

echo "--- 1) Sunucu ayakta mi? ---"
CODE=$(curl -s -o "$OUT" -w '%{http_code}' --max-time 10 "$API/health") || {
  echo "ULASILAMADI. uvicorn calisiyor mu?"; exit 1; }
echo "HTTP $CODE"; pretty "$OUT"
echo
echo "NOT: ocr_ready/model_ready false ise sunucu HALA ISINIYOR."
echo "     Terminalde 'HAZIR - toplam ... sn' satirini bekle."
echo

if [ -z "$IMG" ]; then
  echo "Bir gorsel yolu ver:  bash test_ai.sh ~/Desktop/test_soru.png"
  rm -f "$OUT"; exit 0
fi
if [ ! -f "$IMG" ]; then
  echo "Dosya bulunamadi: $IMG"; rm -f "$OUT"; exit 1
fi

echo "--- 2) OCR + tahmin ($IMG) ---"
START=$(date +%s)
# --max-time YOK: ilk yuklemede dakikalarca surebilir, curl vazgecmesin.
CODE=$(curl -s -o "$OUT" -w '%{http_code}' -X POST "$API/api/v1/predict" -F "file=@$IMG")
RC=$?
ELAPSED=$(( $(date +%s) - START ))
echo "curl cikis kodu: $RC | HTTP: ${CODE:-yok} | sure: ${ELAPSED} sn"
if [ "$RC" -ne 0 ]; then
  echo "CURL BASARISIZ (kod $RC). Baglanti kopmus olabilir."
elif [ ! -s "$OUT" ]; then
  echo "YANIT GOVDESI BOS. Sunucu loglarina bak."
else
  pretty "$OUT"
fi
echo
echo "--- 3) Egitim verisi durumu ---"
if [ -f app/data/training_data.jsonl ]; then
  echo "$(wc -l < app/data/training_data.jsonl | tr -d ' ') kayitli ornek"
else
  echo "training_data.jsonl yok (uygulamadan soru kaydedince olusur)"
fi
rm -f "$OUT"