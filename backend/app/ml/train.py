"""
Trains one RandomForestClassifier per condition family on the synthetic,
rule-derived dataset (see dataset.py) and saves artifacts under app/models/.

Usage:
    python -m app.ml.train [--n 20000] [--seed 42]
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from app.conditions import FAMILIES, feature_columns
from app.ml.dataset import build_dataset

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
LIME_BACKGROUND_SIZE = 2000


def train_family(family_id: str, n: int, seed: int) -> dict:
    X, y = build_dataset(family_id, n=n, seed=seed)
    cols = feature_columns(family_id)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=seed, stratify=y
    )

    pipeline = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("classifier", RandomForestClassifier(
            n_estimators=200, max_depth=8, class_weight="balanced_subsample",
            random_state=seed, n_jobs=-1,
        )),
    ])
    pipeline.fit(X_train, y_train)

    y_pred = pipeline.predict(X_test)
    accuracy = accuracy_score(y_test, y_pred)
    f1_macro = f1_score(y_test, y_pred, average="macro")

    out_dir = MODELS_DIR / family_id
    out_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, out_dir / "pipeline.joblib")

    with open(out_dir / "feature_names.json", "w") as f:
        json.dump(cols, f)
    with open(out_dir / "class_labels.json", "w") as f:
        json.dump(list(pipeline.named_steps["classifier"].classes_), f)

    X_train_imputed = pipeline.named_steps["imputer"].transform(X_train)
    rng = np.random.default_rng(seed)
    sample_idx = rng.choice(len(X_train_imputed), size=min(LIME_BACKGROUND_SIZE, len(X_train_imputed)), replace=False)
    np.save(out_dir / "X_train_sample.npy", X_train_imputed[sample_idx])

    metadata = {
        "family_id": family_id,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "n_samples": n,
        "seed": seed,
        "accuracy": round(float(accuracy), 4),
        "f1_macro": round(float(f1_macro), 4),
        "classes": list(pipeline.named_steps["classifier"].classes_),
        "features": cols,
    }
    with open(out_dir / "metadata.json", "w") as f:
        json.dump(metadata, f, indent=2)

    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Train condition-family classifiers on synthetic data.")
    parser.add_argument("--n", type=int, default=20000)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Training {len(FAMILIES)} condition-family models (n={args.n}, seed={args.seed})...\n")

    results = []
    for family_id in FAMILIES:
        meta = train_family(family_id, n=args.n, seed=args.seed)
        results.append(meta)
        print(f"  {family_id:16s} acc={meta['accuracy']:.4f}  f1_macro={meta['f1_macro']:.4f}  classes={meta['classes']}")

    print(f"\nDone. Artifacts written to {MODELS_DIR}")


if __name__ == "__main__":
    main()
