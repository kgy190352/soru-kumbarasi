# Yasal sayfaları GitHub Pages'te yayınlama

Google Play, gizlilik politikasının **herkese açık bir URL'de** yayınlanmasını
zorunlu tutuyor. GitHub Pages ücretsiz ve kabul ediliyor.

## Adımlar

1. **E-posta adresini yaz.** Üç HTML dosyasında da `E_POSTA_ADRESIN` yazan yerleri
   gerçek iletişim adresinle değiştir:
   ```bash
   cd ~/dev/soru-kumbarasi/docs
   sed -i '' 's/E_POSTA_ADRESIN/seninmailin@ornek.com/g' *.html
   ```

2. **GitHub deposu oluştur** (github.com → New repository → `soru-kumbarasi`, Public).

3. **Projeyi it:**
   ```bash
   cd ~/dev/soru-kumbarasi
   git add .
   git commit -m "Uygulama + backend + yasal sayfalar"
   git branch -M main
   git remote add origin https://github.com/KULLANICI-ADIN/soru-kumbarasi.git
   git push -u origin main
   ```

4. **Pages'i aç:** Depo → Settings → Pages → Source: `Deploy from a branch`
   → Branch: `main`, klasör: `/docs` → Save.

5. Birkaç dakika sonra adresler hazır olur:
   - `https://KULLANICI-ADIN.github.io/soru-kumbarasi/`
   - `https://KULLANICI-ADIN.github.io/soru-kumbarasi/gizlilik.html`
   - `https://KULLANICI-ADIN.github.io/soru-kumbarasi/kosullar.html`

## Depoyu herkese açık yapmak istemiyorsan

Depo private olabilir ama Pages ücretsiz planda yalnızca public depolarda çalışır.
Alternatif: yalnızca bu üç HTML'i içeren ayrı bir public depo aç
(`sorukumbarasi-legal` gibi), asıl kodu private tut.

## Önemli

`.gitignore` dosyanda şunların olduğundan emin ol; aksi halde gizli veriler
GitHub'a çıkar:

```
node_modules/
backend/venv/
backend/models/
backend/app/data/social.db
backend/app/data/training_data.jsonl
.expo/
*.keystore
*.jks
google-services.json
```