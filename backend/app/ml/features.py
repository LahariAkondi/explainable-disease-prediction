"""
Turns a raw patient dict (same shape as collectPatient() in js/app.js) into
the numeric feature vector a given condition family's classifier expects.

Missing categorical fields are encoded as -1 (an explicit "not tested"
category, distinct from "negative"). Missing continuous fields are encoded
as NaN and filled by a median SimpleImputer inside each family's sklearn
Pipeline — so -1 is never touched by imputation, only true NaNs are.
"""
from __future__ import annotations

import math

import numpy as np

from app.conditions import CATEGORICAL_ENCODINGS, feature_columns
from app.rules import bmi_of

MISSING_CATEGORICAL = -1


def _has_diabetes_flag(patient: dict) -> float:
    g, a1c = patient.get("fastingGlucose"), patient.get("hba1c")
    if g is None and a1c is None:
        return math.nan
    return 1.0 if (g is not None and g >= 126) or (a1c is not None and a1c >= 6.5) else 0.0


def _has_hypertension_flag(patient: dict) -> float:
    s, d = patient.get("systolic"), patient.get("diastolic")
    if s is None and d is None:
        return math.nan
    return 1.0 if (s is not None and s >= 140) or (d is not None and d >= 90) else 0.0


_DERIVED = {
    "bmi": lambda p: bmi_of(p.get("height"), p.get("weight")) or math.nan,
    "has_diabetes_flag": _has_diabetes_flag,
    "has_hypertension_flag": _has_hypertension_flag,
}


def field_value(patient: dict, field: str) -> float:
    if field in CATEGORICAL_ENCODINGS:
        raw = patient.get(field)
        return float(CATEGORICAL_ENCODINGS[field].get(raw, MISSING_CATEGORICAL))
    if field in _DERIVED:
        return float(_DERIVED[field](patient))
    value = patient.get(field)
    return float(value) if value is not None else math.nan


def build_feature_row(patient: dict, family_id: str) -> dict[str, float]:
    return {field: field_value(patient, field) for field in feature_columns(family_id)}


def build_feature_matrix(patients: list[dict], family_id: str) -> np.ndarray:
    cols = feature_columns(family_id)
    return np.array([[field_value(p, f) for f in cols] for p in patients], dtype=float)


def humanize_feature(field: str) -> str:
    overrides = {
        "fastingGlucose": "Fasting Glucose", "hba1c": "HbA1c", "bmi": "BMI",
        "systolic": "Systolic BP", "diastolic": "Diastolic BP",
        "totalCholesterol": "Total Cholesterol", "hdl": "HDL", "ldl": "LDL",
        "triglycerides": "Triglycerides", "sgot": "SGOT/AST", "sgpt": "SGPT/ALT",
        "bilirubin": "Bilirubin", "tsh": "TSH", "hemoglobin": "Hemoglobin",
        "urineLeukocytes": "Urine Leukocytes", "urineNitrites": "Urine Nitrites",
        "urinePusCells": "Urine Pus Cells", "urineProtein": "Urine Protein",
        "urineBlood": "Urine Blood", "urineGlucose": "Urine Glucose",
        "has_diabetes_flag": "Diabetes Indicator", "has_hypertension_flag": "Hypertension Indicator",
        "age": "Age", "gender": "Gender", "height": "Height", "weight": "Weight",
    }
    return overrides.get(field, field)
