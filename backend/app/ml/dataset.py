"""
Synthetic training data generation.

There is no real clinical dataset available for this project. Instead:
1. Sample realistic, *complete* synthetic patient profiles (mixtures of
   "typical" and "at-risk" distributions per field).
2. Label each complete profile by running it through app/rules.py — the same
   clinical-threshold logic originally hardcoded in js/rules.js — so labels
   are exactly what the site has always considered clinically meaningful.
3. Add a small amount of label noise so models learn a smoothed boundary
   rather than a lookup table.
4. Only *after* labeling, randomly null out a subset of fields per row to
   simulate partial form submissions, matching what the model will actually
   see at inference time (users rarely fill in every field).

This makes the resulting classifiers' near-perfect held-out accuracy an
expected consequence of construction, not a claim about real diagnostic
performance — documented in backend/README.md.
"""
from __future__ import annotations

import random

import numpy as np

from app.ml.features import build_feature_matrix
from app.rules import RULE_FUNCS

RAW_FIELDS = [
    "age", "gender", "height", "weight", "systolic", "diastolic",
    "fastingGlucose", "hba1c", "hemoglobin", "tsh",
    "totalCholesterol", "hdl", "ldl", "triglycerides", "sgot", "sgpt", "bilirubin",
    "urineGlucose", "urineProtein", "urineBlood", "urineLeukocytes", "urineNitrites", "urinePusCells",
]

_CATEGORICAL_CHOICES = {
    "urineGlucose": (["negative", "trace", "positive"], [0.85, 0.05, 0.10]),
    "urineProtein": (["negative", "trace", "positive"], [0.80, 0.10, 0.10]),
    "urineBlood": (["negative", "positive"], [0.90, 0.10]),
    "urineLeukocytes": (["negative", "positive"], [0.85, 0.15]),
    "urineNitrites": (["negative", "positive"], [0.90, 0.10]),
}


def _mixture(rng: np.random.Generator, n: int, normal: tuple[float, float], at_risk: tuple[float, float],
             at_risk_weight: float, lo: float, hi: float) -> np.ndarray:
    is_risk = rng.random(n) < at_risk_weight
    values = np.where(
        is_risk,
        rng.normal(at_risk[0], at_risk[1], n),
        rng.normal(normal[0], normal[1], n),
    )
    return np.clip(values, lo, hi)


def sample_patients(n: int, seed: int) -> list[dict]:
    rng = np.random.default_rng(seed)

    gender = rng.choice(["male", "female"], size=n, p=[0.5, 0.5])
    age = np.clip(rng.normal(45, 18, n), 1, 95)

    height_mean = np.where(gender == "male", 170, 158)
    height = np.clip(rng.normal(height_mean, 7, n), 130, 210)
    bmi_sample = _mixture(rng, n, (22, 2.5), (32, 5), 0.30, 14, 55)
    weight = np.clip(bmi_sample * (height / 100) ** 2, 30, 180)

    systolic = _mixture(rng, n, (118, 10), (150, 15), 0.28, 85, 220)
    diastolic = np.clip(systolic * 0.63 + rng.normal(0, 6, n), 50, 130)

    fasting_glucose = _mixture(rng, n, (90, 8), (160, 40), 0.25, 55, 400)
    hba1c = np.clip(4 + fasting_glucose / 38 + rng.normal(0, 0.3, n), 4, 14)

    hb_mean = np.where(gender == "female", 12.5, 14.0)
    hemoglobin = np.where(
        rng.random(n) < 0.15,
        rng.normal(9.0, 1.5, n),
        rng.normal(hb_mean, 1.3, n),
    )
    hemoglobin = np.clip(hemoglobin, 4, 19)

    tsh = np.select(
        [rng.random(n) < 0.08, rng.random(n) < 0.20],
        [np.clip(rng.normal(0.2, 0.15, n), 0.01, 0.39), np.clip(rng.normal(8, 4, n), 4.1, 25)],
        default=np.clip(rng.normal(2, 1, n), 0.4, 4.0),
    )

    total_cholesterol = _mixture(rng, n, (180, 25), (250, 30), 0.30, 100, 400)
    hdl_mean = np.where(gender == "female", 55, 45)
    hdl = np.clip(rng.normal(hdl_mean, 10, n), 20, 100)
    ldl = np.clip(total_cholesterol * 0.55 + rng.normal(0, 15, n), 40, 260)
    triglycerides = _mixture(rng, n, (120, 40), (220, 60), 0.30, 30, 600)

    sgot = _mixture(rng, n, (25, 8), (80, 50), 0.20, 5, 400)
    sgpt = _mixture(rng, n, (25, 8), (85, 55), 0.20, 5, 400)
    bilirubin = _mixture(rng, n, (0.7, 0.3), (2.5, 1.5), 0.15, 0.1, 12)
    urine_pus_cells = _mixture(rng, n, (3, 2), (12, 8), 0.20, 0, 60)

    patients = []
    for i in range(n):
        p = {
            "age": round(float(age[i]), 1), "gender": str(gender[i]),
            "height": round(float(height[i]), 1), "weight": round(float(weight[i]), 1),
            "systolic": round(float(systolic[i])), "diastolic": round(float(diastolic[i])),
            "fastingGlucose": round(float(fasting_glucose[i])), "hba1c": round(float(hba1c[i]), 1),
            "hemoglobin": round(float(hemoglobin[i]), 1), "tsh": round(float(tsh[i]), 2),
            "totalCholesterol": round(float(total_cholesterol[i])), "hdl": round(float(hdl[i])),
            "ldl": round(float(ldl[i])), "triglycerides": round(float(triglycerides[i])),
            "sgot": round(float(sgot[i])), "sgpt": round(float(sgpt[i])), "bilirubin": round(float(bilirubin[i]), 2),
            "urinePusCells": round(float(urine_pus_cells[i])),
        }
        for field, (choices, probs) in _CATEGORICAL_CHOICES.items():
            p[field] = str(rng.choice(choices, p=probs))
        patients.append(p)
    return patients


def _label_for_family(patient: dict, family_id: str) -> str:
    fn = dict(RULE_FUNCS)[family_id]
    tmp: list[dict] = []
    fn(patient, tmp)
    if not tmp:
        return "none"
    finding = tmp[0]
    return f"{finding['id']}:{finding['severity']}"


def _apply_missingness(patients: list[dict], rng: np.random.Generator, drop_prob: float = 0.18) -> list[dict]:
    out = []
    for p in patients:
        q = dict(p)
        for field in RAW_FIELDS:
            if field in ("age", "gender"):  # always present in a real submission
                continue
            if rng.random() < drop_prob:
                q[field] = None
        out.append(q)
    return out


def _add_label_noise(labels: list[str], rng: np.random.Generator, noise: float = 0.025) -> list[str]:
    classes = sorted(set(labels))
    if len(classes) < 2:
        return labels
    out = list(labels)
    for i in range(len(out)):
        if rng.random() < noise:
            alt = [c for c in classes if c != out[i]]
            out[i] = str(rng.choice(alt))
    return out


def build_dataset(family_id: str, n: int = 20000, seed: int = 42):
    complete = sample_patients(n, seed)
    labels = [_label_for_family(p, family_id) for p in complete]

    rng = np.random.default_rng(seed + 1)
    labels = _add_label_noise(labels, rng)

    incomplete = _apply_missingness(complete, np.random.default_rng(seed + 2))
    X = build_feature_matrix(incomplete, family_id)
    return X, labels
