from typing import List, Optional
from pydantic import BaseModel


class Prediction(BaseModel):
    examType: str
    subject: str
    topic: str
    confidence: float
    # "hybrid" = sozluk + sinir agi, "net" = sadece sinir agi
    source: Optional[str] = None


class PredictTextIn(BaseModel):
    text: str


class PredictOut(BaseModel):
    ocr_text: str
    predictions: List[Prediction]


class FeedbackIn(BaseModel):
    text: str
    examType: str
    subject: str
    topic: str


class FeedbackOut(BaseModel):
    status: str
    total_samples: int