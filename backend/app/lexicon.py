"""Sozluk (lexical) tabanli eslestirme katmani.

NEDEN VAR: Sinir agi 295 sinifi ~5'er kisa ornekle ogreniyor; gercek
OCR metni ise 200+ karakterlik gurultulu bir paragraf. TF-IDF vektorleri
bu iki dagilimda cok farkli oldugu icin ag neredeyse duz (uniform)
olasilik uretiyordu (%4 guven = rastgeleye yakin).

Bu katman deterministik ve hizli: konu adlarindaki + anahtar
kelimelerdeki koklerin metinde GECIP GECMEDIGINE bakar. Turkce ekleri
ele almak icin kok-onek eslesmesi kullanilir ("polinom" koku,
"polinomlari" kelimesinin onekidir -> eslesme).

Nihai tahmin classifier.py'de ag + sozluk harmanlanarak uretilir.
"""

import json
import os
import re

from .settings import PKG_DATA_DIR

TOPICS_PATH = os.path.join(PKG_DATA_DIR, "topics.json")

# Konu ayirt etmeyen, her soruda gecen kelimeler.
STOPWORDS = {
    "icin", "gore", "buna", "asagidakilerden", "hangisi", "hangisidir",
    "kactir", "kacdir", "nedir", "olur", "olan", "olarak", "veya", "ile",
    "bir", "biri", "birinin", "bunlar", "gibi", "daha", "cok", "her",
    "yalnizca", "sadece", "kosullarini", "saglayan", "vardir", "toplami",
    "verilen", "veriliyor", "buldunuz", "bulunuz", "hesaplayiniz",
    "sayisi", "sayilari", "deger", "degeri", "ifade", "ifadesi", "soru",
    "konu", "konusu", "test", "testi", "coz", "asagida", "yukarida",
    "tyt", "ayt", "ve", "de", "da", "bu", "su", "o",
    # Neredeyse her soruda gecen, konu ayirt etmeyen matematik kelimeleri.
    # ("tam sayisi" ifadesi yuzunden polinom sorusu "Temel Kavramlar"
    #  ile karisiyordu - gercek bir hataydi.)
    "sayi", "tam", "toplam", "carpim", "esit", "esittir", "buyuk",
    "kucuk", "pozitif", "negatif", "kac", "kacinci", "bulun",
    "yapi", "yapilan", "olusan", "ozellik", "ozellikleri", "ilgili",
    # "alan" hem matematikte (yuzey olcusu) hem "Felsefe Alani" konu
    # adinda geciyordu; geometri sorulari felsefeye kayiyordu. Ayni
    # sekilde "birim" -> "Derisim Birimleri". Bunlar ayirt edici degil.
    "alan", "alani", "alanlari", "birim", "birimi", "birimleri",
    "deger", "degeri", "degerleri", "sekil", "sekli", "durum", "durumu",
    "olcu", "olcusu", "dir", "olur", "verilmistir",
    # "bolge" geometride "tarali bolgenin alani" olarak gecer;
    # cografyadaki "Bolge" konularina kayiyordu.
    "bolge", "bolgesi", "bolgenin", "bolgeler", "proje", "projeleri",
}

# Konu adinin kendisi yetmediginde ayirt ediciligi artiran kok/ifadeler.
TOPIC_TERMS = {
    "Felsefe Alanı": ["felsefe nedir", "filozof", "felsefi dusunce", "felsefenin islevi", "felsefeye"],
    "Derişim Birimleri": ["derisim", "molarite", "molalite", "ppm", "kutlece yuzde"],
    "Açılar ve Üçgenler": ["ucgen", "dik ucgen", "hipotenus", "ikizkenar", "eskenar", "aci ortay", "kenarortay"],
    "Açı Kenar Bağlantıları": ["hipotenus", "pisagor", "aci kenar", "kosinus teoremi"],
    "Üçgende Alan ve Benzerlik": ["ucgende benzerlik", "benzerlik orani", "yukseklik"],
    "Fonksiyonel Gruplar": ["alkol", "eter", "ester", "karboksil", "aldehit", "keton", "organik"],
    "Toplumsal Yapı": ["toplumsal yapi", "sosyal tabaka", "toplumsal degisme"],
    "Polinomlar": ["polinom", "p(x)", "q(x)", "katsayilar", "sabit terim", "derece", "carpanlarina"],
    "Çarpanlara Ayırma": ["carpanlarina ayirma", "ozdeslik", "carpan"],
    "İkinci Dereceden Denklemler": ["diskriminant", "kokler toplami", "kokler carpimi", "ax2+bx+c"],
    "2. Dereceden Denklemler": ["diskriminant", "kokler toplami", "kokler carpimi"],
    "Parabol": ["parabol", "tepe noktasi", "simetri ekseni"],
    "Basit Eşitsizlikler": ["esitsizlik", "esitsizligin cozum", "isaret tablosu", "< 0", "> 0"],
    "Denklem Çözme": ["denklemi saglayan", "cozum kumesi", "denklemin koku"],
    "Türev": ["turev", "f'(x)", "tegetin egimi", "anlik degisim", "maksimum minimum"],
    "İntegral": ["integral", "dx", "egri altinda kalan alan", "ilkel fonksiyon"],
    "Limit": ["limit", "lim", "sonsuza giderken", "sagdan soldan"],
    "Trigonometri": ["sinus", "kosinus", "tanjant", "cotanjant", "sin", "cos", "tan", "birim cember", "radyan"],
    "Logaritma": ["logaritma", "log", "ln ", "taban"],
    "Diziler": ["dizi", "aritmetik dizi", "geometrik dizi", "genel terim", "ortak fark"],
    "Fonksiyonlar": ["fonksiyon", "f(x)", "tanim kumesi", "goruntu kumesi", "bileske", "ters fonksiyon"],
    "Karmaşık Sayılar": ["karmasik", "sanal birim", "i2 = -1", "modul"],
    "Permütasyon - Kombinasyon": ["permutasyon", "kombinasyon", "faktoriyel", "kac farkli sekilde"],
    "Permütasyon-Kombinasyon-Olasılık-Binom": ["permutasyon", "kombinasyon", "binom", "faktoriyel", "olasilik"],
    "Olasılık": ["olasilik", "zar", "torbadan", "rastgele", "madeni para"],
    "İstatistik": ["aritmetik ortalama", "medyan", "mod", "standart sapma", "histogram"],
    "Kümeler - Kartezyen Çarpım": ["kume", "kesisim", "birlesim", "alt kume", "kartezyen"],
    "Kümeler ve Kartezyen Çarpım": ["kume", "kesisim", "birlesim", "alt kume", "kartezyen"],
    "Mantık": ["onerme", "dogruluk tablosu", "totoloji", "ise", "vekil"],
    "Mutlak Değer": ["mutlak deger", "|x", "mutlak"],
    "Üslü İfadeler": ["uslu", "uzeri", "kuvvet"],
    "Üslü Sayılar": ["uslu", "uzeri", "kuvvet"],
    "Köklü İfadeler": ["koklu", "karekok", "kok icinde"],
    "Köklü Sayılar": ["koklu", "karekok", "kok icinde"],
    "Problemler": ["yas problemi", "isci havuz", "hiz yol zaman", "kar zarar", "yuzde", "karisim problemi"],
    "Oran - Orantı": ["oran", "oranti", "dogru oranti", "ters oranti"],
    "Sayı Basamakları": ["basamak", "basamakli", "rakamlarin", "onlar basamagi"],
    "Bölünebilme Kuralları": ["bolunebilme", "bolen", "kalan", "tam bolunur"],
    "Bölme ve Bölünebilme": ["bolunebilme", "bolen", "kalan", "tam bolunur"],
    "OBEB - OKEK": ["obeb", "okek", "ebob", "ekok"],
    "EBOB - EKOK": ["ebob", "ekok", "obeb", "okek"],
    "Temel Kavramlar": ["ardisik", "asal", "dogal sayilar", "tek ve cift"],
    "Rasyonel Sayılar": ["rasyonel", "kesir", "pay", "payda"],
    "Paragraf": ["parcada", "parcanin", "yazar", "ana dusunce", "anlatim bicimi", "parcadan"],
    "Cümlede Anlam": ["cumlede anlatilmak", "anlamca en yakin", "cumleden kesin"],
    "Sözcükte Anlam": ["alti cizili", "mecaz anlam", "gercek anlam", "yan anlam", "terim anlam"],
    "Dil Bilgisi": ["fiilimsi", "ozne", "yuklem", "tumlec", "sifat tamlamasi", "isim tamlamasi", "ek fiil"],
    "Yazım Kuralları": ["yazim yanlisi", "buyuk harf", "birlesik kelime", "yazimi"],
    "Noktalama İşaretleri": ["noktalama", "virgul", "noktali virgul", "tirnak isareti", "kesme isareti"],
    "Ses Bilgisi": ["ses olayi", "unlu dusmesi", "unsuz benzesmesi", "kaynastirma"],
    "Anlatım Bozukluğu": ["anlatim bozuklugu", "gereksiz kullanim"],
    "Optik": ["ayna", "mercek", "isik isini", "odak", "kirilma", "yansima"],
    "Basınç": ["basinc", "pascal", "acik hava basinci", "manometre"],
    "Kaldırma Kuvveti": ["kaldirma kuvveti", "arsimet", "yuzen", "batan", "sivi icinde"],
    "Hareket ve Kuvvet": ["ivme", "net kuvvet", "surtunme", "konum zaman", "hiz zaman grafigi"],
    "Elektrik ve Manyetizma": ["direnc", "ampermetre", "voltmetre", "devre", "manyetik alan", "miknatis"],
    "Elektrostatik": ["yuk", "coulomb", "elektroskop"],
    "Dalgalar": ["dalga boyu", "frekans", "girisim", "kirinim"],
    "Isı, Sıcaklık ve Genleşme": ["isi", "sicaklik", "genlesme", "kalori", "hal degisimi"],
    "İş, Güç, Enerji": ["is guc enerji", "kinetik enerji", "potansiyel enerji", "verim"],
    "Madde ve Özellikleri": ["ozkutle", "yogunluk", "esnek", "adezyon"],
    "Asit, Baz ve Tuzlar": ["asit", "baz", "ph", "notrlesme", "turnusol"],
    "Karışımlar": ["homojen", "heterojen", "cozelti", "derisim", "damitma", "ayirma"],
    "Periyodik Tablo": ["periyodik", "grup", "periyot", "elektron dizilimi"],
    "Atomun Yapısı": ["proton", "notron", "elektron", "izotop", "atom numarasi"],
    "Kimyasal Türler Arası Etkileşimler": ["iyonik bag", "kovalent", "hidrojen bagi", "molekul"],
    "Maddenin Halleri": ["kati", "sivi", "gaz", "buharlasma", "erime"],
    "Kimyasal Hesaplamalar": ["mol", "avogadro", "molekul kutlesi", "denklestir"],
    "Kalıtım": ["genotip", "fenotip", "caprazlama", "baskin", "cekinik", "kan grubu", "gen"],
    "Hücre ve Organelleri": ["hucre", "mitokondri", "ribozom", "organel", "zar"],
    "Hücre Bölünmeleri ve Üreme": ["mitoz", "mayoz", "kromozom", "eseyli ureme"],
    "Ekosistem Ekoloji": ["ekosistem", "besin zinciri", "uretici", "tuketici", "ayristirici"],
    "Canlıların Sınıflandırılması": ["siniflandirma", "alem", "tur", "bakteri", "mantar"],
    "Milli Mücadele": ["kurtulus savasi", "tbmm", "sakarya", "lozan", "misakimilli"],
    "Atatürkçülük ve Türk İnkılabı": ["ataturk ilkeleri", "inkilap", "cumhuriyetcilik", "laiklik", "halkcilik"],
    "İklim Bilgisi": ["iklim", "yagis", "sicaklik ortalamasi", "izoterm", "akdeniz iklimi"],
    "Harita Bilgisi": ["harita", "olcek", "izohips", "es yukselti"],
    "Nüfus ve Yerleşme": ["nufus", "goc", "yerlesme", "nufus piramidi"],
    "Doğal Afetler": ["deprem", "heyelan", "sel", "cig", "afet"],
    "Bilgi Felsefesi": ["epistemoloji", "bilginin kaynagi", "dogruluk olcutu"],
    "Ahlak Felsefesi": ["etik", "ahlaki eylem", "iyi kotu", "erdem"],
    "Varlık Felsefesi": ["ontoloji", "varlik"],
    "Bilim Felsefesi": ["bilim felsefesi", "paradigma", "tumevarim"],
    "Siyaset Felsefesi": ["devlet", "mesruiyet", "iktidar"],
    "Din Felsefesi": ["tanri", "teoloji", "inanc"],
}

STEM_LEN = 6

_TR_MAP = str.maketrans("ÇĞİIÖŞÜçğıöşü", "cgiiosucgiosu")


def normalize_tr(text: str) -> str:
    """Turkce'ye duyarli kucultme + aksan sadelestirme."""
    text = str(text).replace("İ", "i").replace("I", "ı")
    text = text.lower().translate(_TR_MAP)
    return re.sub(r"\s+", " ", text).strip()


def _tokens(text: str):
    return [t for t in re.split(r"[^a-z0-9]+", normalize_tr(text)) if t]


def _content_tokens(text: str, min_len: int = 4):
    return [t for t in _tokens(text) if len(t) >= min_len and t not in STOPWORDS]


# =====================================================================
# ALAN (DOMAIN) TESPITI
#
# NEDEN: Tek tek kelime elemek yetmiyordu. "alan", "birim", "bolge"
# gibi kelimeler hem matematikte hem sosyal bilimlerde geciyor ve
# geometri sorulari cografya/felsefe konularina kayiyordu.
#
# COZUM: Metnin hangi ALANA ait oldugunu once kabaca belirle
# (matematik / turkce / fen / sosyal), sonra o alana ait OLMAYAN
# derslerin puanini sert bicimde dusur. Boylece tek bir ortak kelime
# yuzunden bambaska bir derse savrulmak imkansiz hale gelir.
# =====================================================================

DOMAIN_MARKERS = {
    "matematik": [
        "ucgen", "aci", "kenar", "hipotenus", "cember", "daire", "kare",
        "dikdortgen", "cokgen", "yamuk", "prizma", "kure", "koni", "silindir",
        "denklem", "fonksiyon", "integral", "turev", "limit", "logaritma",
        "polinom", "matris", "vektor", "olasilik", "permutasyon", "kombinasyon",
        "kesir", "rasyonel", "asal", "bolen", "kalan", "carpan", "us", "kok",
        "kactir", "hesaplayiniz", "esitligi", "esitsizlik", "grafik", "koordinat",
        "sin", "cos", "tan", "log", "pisagor", "cevresi", "hacmi", "cm", "dik",
    ],
    "turkce": [
        "parca", "parcada", "parcanin", "yazar", "cumle", "cumlede", "sozcuk",
        "sozcugun", "anlatim", "paragraf", "noktalama", "yazim", "virgul",
        "fiilimsi", "ozne", "yuklem", "tumlec", "tamlama", "edebiyat", "siir",
        "roman", "oyku", "mecaz", "deyim", "atasozu", "vurgu", "dize",
    ],
    "fen": [
        "hucre", "atom", "molekul", "element", "bilesik", "tepkime", "cozelti",
        "asit", "baz", "mol", "gen", "kromozom", "protein", "enzim", "dna",
        "kuvvet", "ivme", "enerji", "isi", "sicaklik", "basinc", "dalga",
        "akim", "gerilim", "direnc", "manyetik", "isik", "mercek", "ayna",
        "fotosentez", "solunum", "kalitim", "ekosistem", "periyodik",
    ],
    "sosyal": [
        "tarih", "osmanli", "devlet", "antlasma", "savas", "padisah", "sultan",
        "iklim", "yagis", "nufus", "goc", "harita", "olcek", "cografi",
        "felsefe", "filozof", "ahlak", "varlik", "bilgi felsefesi",
        "ayet", "peygamber", "islam", "ibadet", "inanc", "medeniyet",
        "cumhuriyet", "inkilap", "ataturk", "mecliss", "anayasa",
    ],
}

SUBJECT_DOMAIN = {
    "Matematik": "matematik", "Geometri": "matematik",
    "Türkçe": "turkce", "Türk Dili ve Edebiyatı": "turkce", "Edebiyat": "turkce",
    "Fizik": "fen", "Kimya": "fen", "Biyoloji": "fen", "Fen Bilimleri": "fen",
    "Tarih": "sosyal", "Coğrafya": "sosyal", "Felsefe": "sosyal",
    "Felsefe Grubu": "sosyal", "Din Kültürü": "sosyal", "Sosyal Bilimler": "sosyal",
}

# Farkli alandaki derslerin puani bu carpanla dusurulur.
CROSS_DOMAIN_PENALTY = 0.15
# Alan tespiti icin gereken en az isaret sayisi (gurultuye karsi).
DOMAIN_MIN_HITS = 2
# Ust alanin ikinciye gore bu kat ustunlugu varsa "belirgin" sayilir.
DOMAIN_DOMINANCE = 1.6


def detect_domain(text: str):
    """Metnin alanini dondurur; belirgin degilse None."""
    prefixes = _text_prefixes(text)
    scores = {}
    for domain, markers in DOMAIN_MARKERS.items():
        hits = 0
        for m in markers:
            toks = [t[:STEM_LEN] for t in _tokens(m) if len(t) >= 2]
            if toks and all(t in prefixes for t in toks):
                hits += 1
        scores[domain] = hits
    ranked = sorted(scores.items(), key=lambda kv: -kv[1])
    top, top_hits = ranked[0]
    second_hits = ranked[1][1] if len(ranked) > 1 else 0
    if top_hits < DOMAIN_MIN_HITS:
        return None
    if second_hits > 0 and top_hits < second_hits * DOMAIN_DOMINANCE:
        return None
    return top


def build_label_terms():
    """Her 'EXAM|DERS|KONU' etiketi icin agirlikli kok listesi uretir.

    Ayrica IDF hesaplanir: cok sayida etikette gecen kokler
    ("fonksi", "goruntu", "sayi" gibi) ayirt edici degildir ve
    agirligi dusurulur. Bu olmadan kisa adli konular, sorudaki
    rastgele bir genel kelime yuzunden one cikiyordu.
    """
    import math

    with open(TOPICS_PATH, encoding="utf-8") as f:
        topics = json.load(f)

    label_terms = {}
    for exam, subjects in topics.items():
        for subject, topic_list in subjects.items():
            for topic in topic_list:
                label = f"{exam}|{subject}|{topic}"
                terms = {}
                for tok in _content_tokens(topic):
                    stem = tok[:STEM_LEN]
                    terms[stem] = max(terms.get(stem, 0), 3.0)
                for tok in _content_tokens(subject):
                    stem = tok[:STEM_LEN]
                    terms[stem] = max(terms.get(stem, 0), 0.6)
                for phrase in TOPIC_TERMS.get(topic, []):
                    for tok in _content_tokens(phrase, min_len=3):
                        stem = tok[:STEM_LEN]
                        terms[stem] = max(terms.get(stem, 0), 2.0)
                label_terms[label] = terms

    # IDF: bir kok kac farkli etikette geciyor?
    df = {}
    for terms in label_terms.values():
        for stem in terms:
            df[stem] = df.get(stem, 0) + 1
    n_labels = len(label_terms)
    idf = {stem: math.log(1.0 + n_labels / c) for stem, c in df.items()}

    # Agirliklari IDF ile olcekle ve on-hesaplanmis normu sakla.
    weighted = {}
    for label, terms in label_terms.items():
        w = {stem: wt * idf.get(stem, 1.0) for stem, wt in terms.items()}
        # Us 0.5 (sqrt) kismi eslesmeleri fazla odullendiriyordu:
        # 9 terimden 2'sini yakalayan etiket, hepsini yakalayanla
        # neredeyse esitleniyordu. 0.72 kapsama oranini one cikarir.
        norm = sum(w.values()) ** 0.72 or 1.0
        weighted[label] = (w, norm)
    return weighted


def _text_prefixes(text: str):
    """Metindeki her kelimenin 3..STEM_LEN uzunlugundaki tum onekleri.

    Turkce ek problemi boyle cozulur: 'aynada' -> {ayn, ayna, aynad, aynada}
    oldugu icin 'ayna' terimi eslesir. Sabit uzunlukta kesme yapsaydik
    'ayna' != 'aynada' olur ve eslesme kacardi (gercek bir hataydi)."""
    out = set()
    for tok in _tokens(text):
        if len(tok) < 3:
            continue
        top = min(len(tok), STEM_LEN)
        for i in range(3, top + 1):
            out.add(tok[:i])
        out.add(tok[:STEM_LEN])
    return out


# Tek bir tesadufi kelime eslesmesi bir etiketi zirveye tasimasin diye
# mutlak kanit esigi. Kapsama ORANI yuksek ama toplam kaniti dusuk
# etiketler (kisa adli konular) boylece bastirilir.
EVIDENCE_SCALE = 9.0


def lexical_scores(text: str, weighted_terms):
    """Metin ile etiket kokleri arasindaki ortusmeyi 0..1 arasi puanlar.
    Metnin alani belirginse, baska alandaki dersler agir sekilde cezalandirilir."""
    import math

    prefixes = _text_prefixes(text)
    domain = detect_domain(text)
    scores = {}
    for label, (terms, norm) in weighted_terms.items():
        hit = 0.0
        for stem, w in terms.items():
            if stem in prefixes:
                hit += w
        saturation = 1.0 - math.exp(-hit / EVIDENCE_SCALE)
        score = (hit / norm) * saturation
        if domain is not None:
            subject = label.split("|")[1]
            subj_domain = SUBJECT_DOMAIN.get(subject)
            if subj_domain is not None and subj_domain != domain:
                score *= CROSS_DOMAIN_PENALTY
        scores[label] = score
    mx = max(scores.values()) if scores else 0.0
    if mx > 0:
        for k in scores:
            scores[k] /= mx
    return scores