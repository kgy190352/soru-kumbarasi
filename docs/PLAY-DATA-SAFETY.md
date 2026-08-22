# Google Play — Data Safety Formu Cevapları

Play Console → App content → Data safety bölümünü doldururken bu tabloyu kullan.
Cevaplar koddaki gerçek veri akışına göre hazırlandı; yanlış beyan uygulamanın
kaldırılmasına yol açabilir, bu yüzden değiştirmeden gir.

## Genel

| Soru | Cevap |
|---|---|
| Uygulaman veri topluyor veya paylaşıyor mu? | **Evet** |
| Aktarımda şifreleme var mı? | **Evet** (HTTPS) |
| Kullanıcı verisinin silinmesini talep edebiliyor mu? | **Evet** — uygulama içi düğme + e-posta |
| Veriler üçüncü taraflarla paylaşılıyor mu? | **Hayır** |
| Bağımsız güvenlik denetimi | Hayır |

## Toplanan veri türleri

### Kişisel bilgiler → Adlar
- Toplanıyor: **Evet** (isteğe bağlı takma ad)
- Paylaşılıyor: Hayır
- İsteğe bağlı mı: **İsteğe bağlı**
- Amaç: **Uygulama işlevselliği**

### Fotoğraflar ve videolar → Fotoğraflar
- Toplanıyor: **Evet**
- Paylaşılıyor: Hayır
- İsteğe bağlı mı: **İsteğe bağlı**
- Amaç: **Uygulama işlevselliği**
- Not (form açıklama alanına yaz): "Fotoğraflar konu tahmini için işlenir ve
  sunucuda saklanmaz. Yalnızca kullanıcı 'fotoğrafları da paylaş' seçeneğini
  açıkça açarsa saklanır."

### Uygulama etkinliği → Uygulama içi eylemler
- Toplanıyor: **Evet** (tekrar sayıları, seri istatistikleri)
- Paylaşılıyor: Hayır
- İsteğe bağlı mı: **İsteğe bağlı** (yalnızca sosyal özellikler kullanılırsa)
- Amaç: **Uygulama işlevselliği**

### Uygulama etkinliği → Kullanıcı tarafından oluşturulan diğer içerik
- Toplanıyor: **Evet** (paylaşılan ders/konu listesi)
- Paylaşılıyor: Hayır
- İsteğe bağlı mı: **İsteğe bağlı**
- Amaç: **Uygulama işlevselliği**

## TOPLANMADIĞINI işaretle

Konum · E-posta adresi · Telefon numarası · Adres · Kişiler · Takvim ·
SMS · Dosyalar ve belgeler · Müzik · Ses · Sağlık ve fitness ·
Finansal bilgiler · Cihaz veya diğer kimlikler · Web geçmişi ·
Uygulama performansı (çökme günlüğü toplamıyoruz) · Reklam kimliği

---

# Diğer zorunlu Play Console bölümleri

## App access
Giriş yapma gerekmiyor. "All functionality is available without special access"
seçeneğini işaretle.

## Ads
"No, my app does not contain ads" — uygulamada reklam yok.

## Content rating (IARC anketi)
- Kategori: **Eğitim / Referans**
- Şiddet, cinsellik, küfür, uyuşturucu, kumar: **Hayır**
- **Kullanıcılar içerik paylaşabiliyor mu: EVET** — bu soruyu doğru cevaplamak
  kritik. Ardından soracakları moderasyon sorularına:
  - Şikayet mekanizması var mı: **Evet**
  - Kullanıcı engelleme var mı: **Evet**
  - İçerik kaldırılabiliyor mu: **Evet** (kullanıcı paylaşımını durdurabilir,
    yönetici şikayet üzerine kaldırabilir)
- Konum paylaşımı: **Hayır**
- Kişisel bilgi paylaşımı: **Hayır**

## Target audience and content
- Hedef yaş aralığı: **13-15, 16-17, 18+** (lise öğrencileri)
- 13 yaş altını hedefliyor mu: **HAYIR** — bunu "hayır" işaretlemek önemli,
  aksi halde Families politikası ve çok daha ağır şartlar devreye girer.
- Çocuklara çekici görünüyor mu ("unintentionally appealing"): Hayır

## Government apps / Financial features / Health
Hepsine **Hayır**.

## Privacy policy URL
`https://KULLANICI-ADIN.github.io/soru-kumbarasi/gizlilik.html`

---

# Apple App Store — Privacy Nutrition Labels

App Store Connect → App Privacy bölümünde:

| Kategori | Bağlantılı mı | Takip için mi | Amaç |
|---|---|---|---|
| User Content → Photos or Videos | Hayır | Hayır | App Functionality |
| User Content → Other User Content | Hayır | Hayır | App Functionality |
| Contact Info → Name (takma ad) | Hayır | Hayır | App Functionality |
| Usage Data → Product Interaction | Hayır | Hayır | App Functionality |

"Data Not Linked to You" olarak işaretle — çünkü paylaşım kodu rastgele üretilir
ve gerçek kimlikle ilişkilendirilemez. "Used to Track You" hepsinde **Hayır**.

Age rating: **12+** (kullanıcı üretimi içerik nedeniyle; 4+ verirsen ret riski var).