"""Egitim altyapisi.

Veri kaynaklari:
1. Seed veri: topics.json'daki 295 konu etiketinden sablonlarla uretilen
   sentetik ornekler + EXTRA_KEYWORDS'teki gercek soru kaliplari.
2. Kullanici verisi: data/training_data.jsonl - uygulamadan gelen her
   kayit (OCR metni + ogrencinin sectigi gercek ders/konu) buraya
   eklenir. `python train.py` calistirildiginda model bu gercek
   verilerle yeniden egitilir ve zamanla isabet artar.

Model: TF-IDF (karakter n-gram, OCR gurultusune dayanikli) -> PyTorch MLP.
"""

import json
import os
import random

import joblib
import numpy as np
import torch
import torch.nn as nn

from .settings import MODEL_DIR, PKG_DATA_DIR, RUNTIME_DIR

TOPICS_PATH = os.path.join(PKG_DATA_DIR, "topics.json")
FEEDBACK_PATH = os.path.join(RUNTIME_DIR, "training_data.jsonl")

MODEL_PATH = os.path.join(MODEL_DIR, "topic_net.pt")
VEC_PATH = os.path.join(MODEL_DIR, "vectorizer.joblib")
META_PATH = os.path.join(MODEL_DIR, "meta.json")

# Gercek soru kaliplari - konu adiyla eslesir, siniflandirmayi guclendirir.
EXTRA_KEYWORDS = {
    "Problemler": ["yaş problemi kaç yaşındadır", "işçi havuz problemi kaç günde", "hız yol zaman problemi", "kar zarar yüzde problemi", "karışım problemi litre"],
    "Türev": ["f'(x) türevini alınız", "teğetin eğimi", "anlık değişim hızı", "fonksiyonun maksimum minimum değeri", "türev kuralları"],
    "İntegral": ["integralini hesaplayınız", "f(x) dx", "eğri altında kalan alan", "belirli integral"],
    "Limit": ["limitini bulunuz", "x sonsuza giderken", "lim x->0", "sağdan soldan limit"],
    "Trigonometri": ["sin cos tan cot", "sinüs teoremi", "birim çember", "trigonometrik denklem", "cos2x"],
    "Logaritma": ["log tabanı", "ln x", "logaritma özellikleri"],
    "Diziler": ["aritmetik dizi", "geometrik dizi ortak çarpan", "dizinin genel terimi"],
    "Paragraf": ["bu parçada yazar", "parçanın ana düşüncesi", "aşağıdakilerden hangisine değinilmemiştir", "parçadan çıkarılabilecek yargı", "anlatım biçimi"],
    "Cümlede Anlam": ["bu cümlede anlatılmak istenen", "anlamca en yakın cümle", "cümleden kesin olarak çıkarılabilecek"],
    "Sözcükte Anlam": ["altı çizili sözcüğün anlamı", "mecaz anlamıyla kullanılmıştır", "gerçek anlam yan anlam"],
    "Dil Bilgisi": ["fiilimsi", "özne yüklem tümleç", "sıfat tamlaması", "ek fiil almış", "isim tamlaması"],
    "Yazım Kuralları": ["yazım yanlışı vardır", "büyük harflerin yazımı", "de nin yazımı", "birleşik kelimelerin yazımı"],
    "Noktalama İşaretleri": ["virgülün kullanımı", "noktalı virgül", "noktalama yanlışı yapılmıştır", "tırnak işareti"],
    "Olasılık": ["olasılığı kaçtır", "zar atılıyor", "torbadan top çekiliyor", "rastgele seçiliyor"],
    "Fonksiyonlar": ["f(x) fonksiyonu veriliyor", "tanım kümesi değer kümesi", "bileşke fonksiyon g(f(x))", "ters fonksiyon"],
    "Üslü İfadeler": ["üslü sayı", "2 üzeri x", "üslü denklem"],
    "Köklü İfadeler": ["karekök içinde", "köklü ifadenin değeri", "kök 2"],
    "Mutlak Değer": ["mutlak değer x", "|x-3| denklemi"],
    "Denklem Çözme": ["denklemini sağlayan x", "denklemin çözüm kümesi", "x kaçtır"],
    "Kümeler - Kartezyen Çarpım": ["kesişim birleşim", "alt küme sayısı", "kartezyen çarpım"],
    "Optik": ["düz ayna küresel ayna", "ince kenarlı mercek", "ışık ışını kırılma", "odak noktası"],
    "Basınç": ["katı basıncı sıvı basıncı", "pascal prensibi", "açık hava basıncı"],
    "Kaldırma Kuvveti": ["sıvının kaldırma kuvveti", "yüzen batan cisim", "arşimet prensibi"],
    "Hareket ve Kuvvet": ["sürtünmesiz ortamda", "net kuvvet ivme", "konum zaman grafiği"],
    "Elektrik ve Manyetizma": ["devrede ampermetre", "direnç paralel seri", "mıknatıs manyetik alan"],
    "Asit, Baz ve Tuzlar": ["asit baz tepkimesi", "ph değeri", "turnusol kağıdı", "nötrleşme"],
    "Karışımlar": ["homojen heterojen karışım", "çözelti derişim", "ayırma yöntemi damıtma"],
    "Periyodik Tablo": ["periyodik sistemde", "grup periyot", "elektron dizilimi"],
    "Kalıtım": ["genotip fenotip", "çaprazlama sonucu", "baskın çekinik gen", "kan grubu"],
    "Hücre ve Organelleri": ["mitokondri ribozom", "hücre zarından geçiş", "organel görevi"],
    "Hücre Bölünmeleri ve Üreme": ["mitoz mayoz bölünme", "kromozom sayısı", "eşeyli üreme"],
    "Ekosistem Ekoloji": ["besin zinciri", "üretici tüketici ayrıştırıcı", "ekosistemde madde döngüsü"],
    "Milli Mücadele": ["kurtuluş savaşı", "tbmm nin açılması", "sakarya meydan muharebesi", "lozan antlaşması"],
    "Atatürkçülük ve Türk İnkılabı": ["atatürk ilkeleri", "inkılaplar", "cumhuriyetçilik laiklik"],
    "İklim Bilgisi": ["akdeniz iklimi karasal iklim", "yağış rejimi", "sıcaklık ortalaması izoterm"],
    "Harita Bilgisi": ["ölçek", "izohips eş yükselti", "haritada uzunluk"],
    "Nüfus ve Yerleşme": ["nüfus piramidi", "nüfus yoğunluğu", "göç"],
    "Bilgi Felsefesi": ["epistemoloji", "bilginin kaynağı", "doğruluk ölçütü"],
    "Ahlak Felsefesi": ["etik", "ahlaki eylem", "iyi kötü"],
}


def normalize(text: str) -> str:
    return " ".join(str(text).lower().replace("i̇", "i").split())


class TopicNet(nn.Module):
    """TF-IDF vektorunu ders/konu sinifina esleyen sinir agi."""

    def __init__(self, in_dim: int, hidden: int, n_classes: int):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, hidden),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(hidden, n_classes),
        )

    def forward(self, x):
        return self.net(x)


def _seed_samples():
    with open(TOPICS_PATH, encoding="utf-8") as f:
        topics = json.load(f)
    texts, labels = [], []
    for exam, subjects in topics.items():
        for subject, topic_list in subjects.items():
            for topic in topic_list:
                label = f"{exam}|{subject}|{topic}"
                variants = [
                    topic,
                    f"{subject} {topic}",
                    f"{topic} sorusu",
                    f"{topic} konusu çöz",
                    f"{exam} {subject} {topic} testi",
                ]
                variants += EXTRA_KEYWORDS.get(topic, [])
                for v in variants:
                    texts.append(v)
                    labels.append(label)
    return texts, labels


def _feedback_samples():
    texts, labels = [], []
    if not os.path.exists(FEEDBACK_PATH):
        return texts, labels
    with open(FEEDBACK_PATH, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
                if row.get("text") and row.get("subject") and row.get("topic"):
                    # Gercek kullanici verisi 3x agirlikli (daha degerli)
                    label = f"{row['examType']}|{row['subject']}|{row['topic']}"
                    for _ in range(3):
                        texts.append(row["text"])
                        labels.append(label)
            except (ValueError, KeyError):
                continue
    return texts, labels


def build_dataset():
    t1, l1 = _seed_samples()
    t2, l2 = _feedback_samples()
    return t1 + t2, l1 + l2


def train(epochs: int = 30, hidden: int = 256, batch_size: int = 256, lr: float = 1e-3):
    from sklearn.feature_extraction.text import TfidfVectorizer

    os.makedirs(MODEL_DIR, exist_ok=True)
    texts, labels = build_dataset()
    label_list = sorted(set(labels))
    label_to_idx = {l: i for i, l in enumerate(label_list)}
    y = np.array([label_to_idx[l] for l in labels], dtype=np.int64)

    vec = TfidfVectorizer(
        analyzer="char_wb", ngram_range=(2, 4), max_features=40000, sublinear_tf=True
    )
    X = vec.fit_transform([normalize(t) for t in texts])

    torch.manual_seed(42)
    random.seed(42)
    model = TopicNet(X.shape[1], hidden, len(label_list))
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)
    loss_fn = nn.CrossEntropyLoss()

    n = X.shape[0]
    indices = np.arange(n)
    model.train()
    for epoch in range(epochs):
        np.random.shuffle(indices)
        total_loss = 0.0
        for start in range(0, n, batch_size):
            idx = indices[start : start + batch_size]
            xb = torch.from_numpy(X[idx].toarray().astype(np.float32))
            yb = torch.from_numpy(y[idx])
            optimizer.zero_grad()
            loss = loss_fn(model(xb), yb)
            loss.backward()
            optimizer.step()
            total_loss += float(loss) * len(idx)
        if (epoch + 1) % 5 == 0:
            print(f"epoch {epoch + 1}/{epochs} - loss: {total_loss / n:.4f}")

    torch.save(model.state_dict(), MODEL_PATH)
    joblib.dump(vec, VEC_PATH)
    with open(META_PATH, "w", encoding="utf-8") as f:
        json.dump(
            {"labels": label_list, "in_dim": X.shape[1], "hidden": hidden},
            f,
            ensure_ascii=False,
        )
    print(f"Model kaydedildi: {len(label_list)} sinif, {n} ornek.")
    return len(label_list), n