"""Tahmin katmani: HIBRIT model (sinir agi + sozluk eslestirme).

NEDEN HIBRIT: Sinir agi 295 sinifi ~5'er kisa sentetik ornekle
ogreniyor; gercek OCR ciktisi ise 200+ karakterlik gurultulu bir
paragraf. Bu dagilim farki yuzunden ag tek basina neredeyse duz
olasilik uretiyordu (%4 guven, rastgeleye yakin ve yanlis konu).

Cozum: deterministik sozluk katmani (lexicon.py) konu koklerinin
metinde gecip gecmedigine bakar; ag ise sozluk sessiz kaldiginda
(hic anahtar kelime yakalanmadiginda) devreye girer. Ikisi olasilik
dagilimi olarak harmanlanir.

Ag, uygulamadan gelen GERCEK etiketli verilerle egitildikce
(training_data.jsonl -> train.py) agirligi dogal olarak artar.
"""

import json
import os
import threading

import joblib
import numpy as np
import torch

from .lexicon import build_label_terms, lexical_scores
from .training import (
    META_PATH,
    MODEL_PATH,
    VEC_PATH,
    TopicNet,
    normalize,
    train,
)

# Harmanlama agirliklari. Sozluk bir sey yakaladiginda baskin olur.
W_NET = 0.30
W_LEX = 0.70
# En iyi skorun bu oraninin altindaki adaylar tamamen elenir. Bu olmadan
# 295 etiketin cogu kismi puan alip guveni sulandiriyordu.
LEX_CUTOFF = 0.75
# Kalan adaylari keskinlestirme ussu.
LEX_SHARPEN = 5
# Bu esigin altinda sozluk "sessiz" sayilir, sadece ag kullanilir.
LEX_MIN = 0.05

_instance = None
_lock = threading.Lock()


class Classifier:
    def __init__(self):
        if not (
            os.path.exists(MODEL_PATH)
            and os.path.exists(VEC_PATH)
            and os.path.exists(META_PATH)
        ):
            print("Model bulunamadi, seed veriyle ilk egitim yapiliyor...")
            train()
        self._load()

    def _load(self):
        with open(META_PATH, encoding="utf-8") as f:
            meta = json.load(f)
        self.labels = meta["labels"]
        self.vec = joblib.load(VEC_PATH)
        self.model = TopicNet(meta["in_dim"], meta["hidden"], len(self.labels))
        self.model.load_state_dict(torch.load(MODEL_PATH, map_location="cpu"))
        self.model.eval()
        self.label_terms = build_label_terms()

    def reload(self):
        self._load()

    def _net_probs(self, text: str) -> np.ndarray:
        x = self.vec.transform([normalize(text)]).toarray().astype(np.float32)
        with torch.no_grad():
            logits = self.model(torch.from_numpy(x))
            return torch.softmax(logits, dim=1)[0].numpy()

    def _lex_probs(self, text: str):
        raw = lexical_scores(text, self.label_terms)
        if not raw or max(raw.values()) < LEX_MIN:
            return None
        mx = max(raw.values())
        arr = np.array([raw.get(lbl, 0.0) for lbl in self.labels], dtype=np.float64)
        arr = np.where(arr >= LEX_CUTOFF * mx, arr, 0.0)
        sharp = arr ** LEX_SHARPEN
        total = sharp.sum()
        if total <= 0:
            return None
        return sharp / total

    def predict(self, text: str, top_k: int = 3):
        net = self._net_probs(text).astype(np.float64)
        lex = self._lex_probs(text)
        if lex is None:
            combined = net
            source = "net"
        else:
            combined = W_NET * net + W_LEX * lex
            source = "hybrid"
        combined = combined / combined.sum()

        order = np.argsort(combined)[::-1][:top_k]
        out = []
        for i in order:
            exam, subject, topic = self.labels[int(i)].split("|")
            out.append(
                {
                    "examType": exam,
                    "subject": subject,
                    "topic": topic,
                    "confidence": round(float(combined[int(i)]), 4),
                    "source": source,
                }
            )
        return out


def get_classifier() -> Classifier:
    global _instance
    if _instance is None:
        with _lock:
            if _instance is None:
                _instance = Classifier()
    return _instance