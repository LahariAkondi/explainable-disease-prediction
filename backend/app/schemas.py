from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel


class PatientIn(BaseModel):
    name: Optional[str] = None
    age: Optional[float] = None
    gender: Optional[Literal["male", "female", "other"]] = None
    height: Optional[float] = None
    weight: Optional[float] = None
    systolic: Optional[float] = None
    diastolic: Optional[float] = None
    fastingGlucose: Optional[float] = None
    hba1c: Optional[float] = None
    hemoglobin: Optional[float] = None
    tsh: Optional[float] = None
    totalCholesterol: Optional[float] = None
    hdl: Optional[float] = None
    ldl: Optional[float] = None
    triglycerides: Optional[float] = None
    sgot: Optional[float] = None
    sgpt: Optional[float] = None
    bilirubin: Optional[float] = None
    urineGlucose: Optional[Literal["negative", "trace", "positive"]] = None
    urineProtein: Optional[Literal["negative", "trace", "positive"]] = None
    urineBlood: Optional[Literal["negative", "positive"]] = None
    urineLeukocytes: Optional[Literal["negative", "positive"]] = None
    urineNitrites: Optional[Literal["negative", "positive"]] = None
    urinePusCells: Optional[float] = None


class ShapItem(BaseModel):
    feature: str
    value: Optional[float] = None
    contribution: float


class LimeItem(BaseModel):
    feature: str
    weight: float


class FindingOut(BaseModel):
    id: str
    name: str
    severity: Literal["high", "moderate", "info", "ok"]
    probability: float
    explanation: str
    recommendations: list[str]
    shap: list[ShapItem] = []
    lime: list[LimeItem] = []


class PredictResponse(BaseModel):
    findings: list[FindingOut]


class HealthResponse(BaseModel):
    status: str
    models_loaded: int


class ModelMetadata(BaseModel):
    family_id: str
    trained_at: str
    n_samples: int
    seed: int
    accuracy: float
    f1_macro: float
    classes: list[str]
    features: list[str]


class ModelMetadataResponse(BaseModel):
    models: list[ModelMetadata]


class HistorySyncRequest(BaseModel):
    entries: list[dict[str, Any]]


class HistorySyncResponse(BaseModel):
    status: str
    count: int
