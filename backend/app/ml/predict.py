"""
Ties together conditions.py (eligibility), rules.py (severity/explanation
text, exactly matching the original js/rules.js behavior) and the trained
models + SHAP/LIME (explain.py) into a single predict_all(patient) call.

Design choice: the *displayed* severity/explanation/recommendations always
come from rules.py (deterministic, matches the original site 1:1). The ML
model's job is to supply a probability and genuine SHAP/LIME attributions
for that same class — so the explanation always matches what's shown, even
if the model's own top prediction would occasionally disagree.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from app.conditions import FAMILIES, is_eligible
from app.ml.explain import FamilyModel, explain_row, load_family_model
from app.ml.features import build_feature_row
from app.rules import NORMAL_FINDING, RULE_FUNCS, SEVERITY_ORDER

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"


def load_all_models(models_dir: Path = MODELS_DIR) -> dict[str, FamilyModel]:
    missing = [fid for fid in FAMILIES if not (models_dir / fid / "pipeline.joblib").exists()]
    if missing:
        raise RuntimeError(
            f"Missing trained model artifacts for: {missing}. Run `python -m app.ml.train` first."
        )
    return {fid: load_family_model(models_dir, fid) for fid in FAMILIES}


def predict_all(patient: dict, models: dict[str, FamilyModel]) -> list[dict]:
    rule_fns = dict(RULE_FUNCS)
    findings: list[dict] = []

    for family_id in FAMILIES:
        if not is_eligible(patient, family_id):
            continue

        tmp: list[dict] = []
        rule_fns[family_id](patient, tmp)
        if not tmp:
            continue
        finding = dict(tmp[0])
        class_key = f"{finding['id']}:{finding['severity']}"

        model = models[family_id]
        raw_row = build_feature_row(patient, family_id)
        x_row = np.array([raw_row[f] for f in model.feature_names], dtype=float)
        x_imputed = model.pipeline.named_steps["imputer"].transform(x_row.reshape(1, -1))[0]

        if class_key in model.class_labels:
            class_idx = model.class_labels.index(class_key)
        else:
            probs_fallback = model.pipeline.predict_proba(x_row.reshape(1, -1))[0]
            class_idx = int(np.argmax(probs_fallback))

        probs = model.pipeline.predict_proba(x_row.reshape(1, -1))[0]
        probability = float(probs[class_idx])
        shap_items, lime_items = explain_row(model, x_imputed, raw_row, class_idx)

        finding["probability"] = round(probability, 4)
        finding["shap"] = shap_items
        finding["lime"] = lime_items
        findings.append(finding)

    if not findings:
        findings.append({**dict(NORMAL_FINDING), "probability": 1.0, "shap": [], "lime": []})

    findings.sort(key=lambda f: SEVERITY_ORDER[f["severity"]])
    return findings
