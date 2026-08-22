# Soru Kumbarası API — Buluta Dağıtım

Backend'i laptoptan çıkarıp 7/24 çalışan bir sunucuya taşıma rehberi.

## Neden gerekli

Uygulama mağazada yayınlandığında kullanıcıların telefonu senin
MacBook'una bağlanamaz. AI tahmini, arkadaş sıralaması, çalışma
odaları — hepsi backend'e bağlı. Sunucu kapalıysa bu özellikler ölür.

## Önce boyut kararı

| Mod | `INSTALL_OCR` | İmaj | RAM | Ne çalışır |
|---|---|---|---|---|
| Tam | `1` | ~700 MB | 1 GB | Her şey (fotoğraftan konu okuma dahil) |
| Hafif | `0` | ~400 MB | 512 MB | Sosyal + metinden konu tahmini; fotoğraf okuma kapalı |

Ücretsiz/ucuz katmanlarda başlamak istiyorsan **hafif** modla başla,
kullanıcı geldikçe tam moda geç. `SK_ENABLE_OCR` ortam değişkeniyle
imajı yeniden derlemeden de kapatabilirsin.

## Seçenek A — Fly.io (önerilen)

Kalıcı disk ücretsiz katmanda da var ve Frankfurt bölgesi Türkiye'ye yakın.

```bash
brew install flyctl
fly auth signup            # veya: fly auth login

cd ~/dev/soru-kumbarasi/backend
fly launch --no-deploy --copy-config     # fly.toml'u kullanır

# Kalıcı disk (SQLite ve eğitim verisi burada yaşar)
fly volumes create sk_data --size 1 --region fra

fly deploy
fly open                   # tarayıcıda /docs açılır
```

İlk dağıtım 5–15 dakika sürer (torch indiriliyor). Sonrakiler hızlıdır.

Düşük RAM'e düşürmek istersen `fly.toml` içinde
`INSTALL_OCR = "0"`, `SK_ENABLE_OCR = "0"` ve `memory = "512mb"` yap.

## Seçenek B — Render.com

```bash
# Projeyi GitHub'a it, sonra Render panelinden "New > Blueprint"
# ile render.yaml'ı seç.
```

Dikkat: Render'ın ücretsiz planında **kalıcı disk yoktur**; her
dağıtımda arkadaş kodları ve eğitim verisi silinir. Gerçek kullanım
için en az Starter planı ve `disk` tanımı gerekir (render.yaml'da hazır).

## Dağıtımdan sonra

1. **Sağlık kontrolü:**
   ```bash
   curl https://SENIN-ADRESIN.fly.dev/health
   ```
   `{"status":"ok","ocr_enabled":true,"model_ready":true,...}` dönmeli.

2. **Mobil tarafı bağla:** `src/constants/config.js` içindeki
   `PROD_API_URL` değerini bu adresle değiştir. Geliştirme sırasında
   hâlâ otomatik olarak yereldeki Mac'e bağlanır; sadece yayınlanan
   derlemede bu adres kullanılır.

3. **CORS'u daralt (opsiyonel):** Mobil uygulama için `*` sorun değil,
   ama ileride web arayüzü eklersen:
   ```bash
   fly secrets set SK_ALLOWED_ORIGINS="https://sorukumbarasi.com"
   ```

## Veri kalıcılığı — kritik

SQLite `/data/social.db` içinde tutulur ve bu dizin kalıcı diske
bağlıdır. Eğer kalıcı disk bağlamazsan konteyner her yeniden
başladığında arkadaş kodları, odalar ve toplanan AI eğitim verisi
kaybolur. `fly volumes create` adımını atlama.

Yedek almak için:
```bash
fly ssh console -C "cat /data/social.db" > yedek-social.db
```

## Modeli yeniden eğitmek

Kullanıcılardan eğitim verisi biriktikçe:
```bash
fly ssh console
python train.py && exit
```
veya çalışan sunucuya istek at:
```bash
curl -X POST https://SENIN-ADRESIN.fly.dev/api/v1/retrain
```