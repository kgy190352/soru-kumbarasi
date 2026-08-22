#!/usr/bin/env bash
# Derleme oncesi kontrol:  bash preflight.sh
set -u
ok=0; warn=0; err=0
say(){ printf '%s %s\n' "$1" "$2"; }
pass(){ say "  ✓" "$1"; ok=$((ok+1)); }
warnf(){ say "  !" "$1"; warn=$((warn+1)); }
fail(){ say "  ✗" "$1"; err=$((err+1)); }

echo "=== 1) Zorunlu dosyalar ==="
for f in app.json eas.json package.json .gitignore \
         assets/images/icon.png assets/images/adaptive-icon.png \
         assets/images/splash-icon.png; do
  [ -f "$f" ] && pass "$f" || fail "$f EKSIK"
done

echo "=== 2) app.json ==="
if node -e "JSON.parse(require('fs').readFileSync('app.json'))" 2>/dev/null; then
  pass "gecerli JSON"
  PID=$(node -p "require('./app.json').expo.extra?.eas?.projectId || ''" 2>/dev/null)
  case "$PID" in
    ""|*EAS_INIT*) fail "projectId ayarlanmamis -> 'eas init' calistir" ;;
    *) pass "projectId: $PID" ;;
  esac
  node -p "require('./app.json').expo.android.package" 2>/dev/null | grep -q '\.' \
    && pass "android.package tanimli" || fail "android.package eksik"
  pass "surum: $(node -p "require('./app.json').expo.version" 2>/dev/null)"
else
  fail "app.json bozuk JSON"
fi

echo "=== 3) Yasal sayfalar ==="
if grep -rq "E_POSTA_ADRESIN" docs/*.html 2>/dev/null; then
  fail "docs/*.html icinde E_POSTA_ADRESIN yer tutucusu duruyor"
else
  pass "iletisim adresi dolduruldu"
fi

echo "=== 4) Gizli dosya sizintisi ==="
for pat in "*.keystore" "*.jks" "backend/app/data/social.db" "google-play-key.json"; do
  if git ls-files --error-unmatch $pat >/dev/null 2>&1; then
    fail "$pat git'e eklenmis - HEMEN cikar"
  fi
done
[ $err -eq 0 ] && pass "izlenen gizli dosya yok"

echo "=== 5) Bulut backend ==="
URL=$(node -p "
  const s=require('fs').readFileSync('src/constants/config.js','utf8');
  (s.match(/PROD_API_URL = '([^']+)'/)||[])[1]||''" 2>/dev/null)
if [ -n "$URL" ]; then
  if curl -s --max-time 12 "$URL/health" | grep -q '\"status\":\"ok\"'; then
    pass "backend saglikli: $URL"
  else
    warnf "backend yanit vermedi: $URL (uyku modundaysa ilk istek yavas olabilir)"
  fi
else
  warnf "PROD_API_URL okunamadi"
fi

echo
echo "SONUC: $ok gecti, $warn uyari, $err hata"
[ $err -eq 0 ] && echo "Derlemeye hazir." || echo "Once hatalari duzelt."