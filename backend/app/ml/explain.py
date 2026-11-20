"""
Builds SHAP TreeExplainer + LIME LimeTabularExplainer for a trained family
model (once, at load time) and extracts top-5 feature attributions for a
specific prediction + class at inference time.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import shap
from lime.lime_tabular import LimeTabularExplainer
from sklearn.pipeline import Pipeline

from app.ml.features import humanize_feature

TOP_K = 5


@dataclass
class FamilyModel:
    family_id: str
    pipeline: Pipeline
    feature_names: list[str]
    class_labels: list[str]
    shap_explainer: shap.TreeExplainer
    lime_explainer: LimeTabularExplainer


def load_family_model(models_dir: Path, family_id: str) -> FamilyModel:
    out_dir = models_dir / family_id
    pipeline: Pipeline = joblib.load(out_dir / "pipeline.joblib")
    feature_names = json.loads((out_dir / "feature_names.json").read_text())
    class_labels = json.loads((out_dir / "class_labels.json").read_text())
    X_train_sample = np.load(out_dir / "X_train_sample.npy")

    shap_explainer = shap.TreeExplainer(pipeline.named_steps["classifier"])
    lime_explainer = LimeTabularExplainer(
        training_data=X_train_sample,
        feature_names=feature_names,
        class_names=class_labels,
        mode="classification",
        discretize_continuous=True,
    )
    return FamilyModel(family_id, pipeline, feature_names, class_labels, shap_explainer, lime_explainer)


def _shap_values_for_class(explainer: shap.TreeExplainer, x_row: np.ndarray, class_idx: int) -> np.ndarray:
    raw = explainer.shap_values(x_row.reshape(1, -1))
    if isinstance(raw, list):
        # older API: one (n_samples, n_features) array per class
        arr = raw[class_idx] if class_idx < len(raw) else raw[-1]
        return np.asarray(arr)[0]
    arr = np.asarray(raw)
    if arr.ndim == 3:
        # (n_samples, n_features, n_classes)
        idx = min(class_idx, arr.shape[2] - 1)
        return arr[0, :, idx]
    return arr[0]


def explain_row(model: FamilyModel, x_imputed_row: np.ndarray, raw_values: dict[str, float],
                 class_idx: int) -> tuple[list[dict], list[dict]]:
    shap_vals = _shap_values_for_class(model.shap_explainer, x_imputed_row, class_idx)
    order = np.argsort(-np.abs(shap_vals))[:TOP_K]
    shap_items = [
        {
            "feature": humanize_feature(model.feature_names[i]),
            "value": raw_values.get(model.feature_names[i]),
            "contribution": round(float(shap_vals[i]), 4),
        }
        for i in order
    ]

    lime_exp = model.lime_explainer.explain_instance(
        x_imputed_row, model.pipeline.predict_proba, labels=[class_idx], num_features=TOP_K,
    )
    lime_pairs = lime_exp.as_list(label=class_idx)
    lime_items = [{"feature": _humanize_lime_desc(desc, model.feature_names), "weight": round(float(w), 4)}
                  for desc, w in lime_pairs]

    return shap_items, lime_items


def _humanize_lime_desc(desc: str, feature_names: list[str]) -> str:
    for name in sorted(feature_names, key=len, reverse=True):
        if name in desc:
            desc = desc.replace(name, humanize_feature(name))
    return desc
