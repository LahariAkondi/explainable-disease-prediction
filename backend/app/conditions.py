"""
Registry of the 10 condition families (one per rule block in rules.py /
js/rules.js). Each family maps to one trained classifier and defines:

- raw: the clinically-authoritative fields that family's rule reads (also
  the fields the classifier's *label* is derived from during training).
- aux: extra context features mixed into the classifier's *input* only, so
  SHAP/LIME have more than one trivial feature to attribute to. The aux
  features never influence the label — they only shape what the model (and
  therefore its explanations) can additionally pick up on.
- eligibility: which raw fields must be present for this family to be
  evaluated at all, mirroring the "skip if required input missing" behavior
  of the original rule blocks.
"""
from __future__ import annotations

FAMILIES: dict[str, dict] = {
    "diabetes": {
        "raw": ["fastingGlucose", "hba1c"],
        "aux": ["age", "gender", "bmi"],
        "eligibility": {"mode": "any", "fields": ["fastingGlucose", "hba1c"]},
    },
    "hypertension": {
        "raw": ["systolic", "diastolic"],
        "aux": ["age", "bmi"],
        "eligibility": {"mode": "any", "fields": ["systolic", "diastolic"]},
    },
    "bmi_status": {
        "raw": ["height", "weight"],
        "aux": ["age", "gender"],
        "eligibility": {"mode": "all", "fields": ["height", "weight"]},
    },
    "dyslipidemia": {
        "raw": ["totalCholesterol", "hdl", "ldl", "triglycerides"],
        "aux": ["age", "gender"],
        "eligibility": {"mode": "any", "fields": ["totalCholesterol", "hdl", "ldl", "triglycerides"]},
    },
    "anemia": {
        "raw": ["hemoglobin"],
        "aux": ["age", "gender"],
        "eligibility": {"mode": "any", "fields": ["hemoglobin"]},
    },
    "liver": {
        "raw": ["sgot", "sgpt", "bilirubin"],
        "aux": ["age"],
        "eligibility": {"mode": "any", "fields": ["sgot", "sgpt", "bilirubin"]},
    },
    "thyroid": {
        "raw": ["tsh"],
        "aux": ["age", "gender"],
        "eligibility": {"mode": "any", "fields": ["tsh"]},
    },
    "uti": {
        "raw": ["urineLeukocytes", "urineNitrites", "urinePusCells"],
        "aux": ["age", "gender"],
        "eligibility": {"mode": "any", "fields": ["urineLeukocytes", "urineNitrites", "urinePusCells"]},
    },
    "kidney": {
        "raw": ["urineProtein", "urineBlood"],
        # documented: derived from the same submission's glucose/BP fields, not new user inputs
        "aux": ["age", "has_diabetes_flag", "has_hypertension_flag"],
        "eligibility": {"mode": "any", "fields": ["urineProtein", "urineBlood"]},
    },
    "glycosuria": {
        # intentionally no aux features: a single categorical signal, so SHAP/LIME
        # will (correctly) show one dominant feature — documented, not a bug.
        "raw": ["urineGlucose"],
        "aux": [],
        "eligibility": {"mode": "any", "fields": ["urineGlucose"]},
    },
}

# Ordinal encodings for categorical raw fields (missing -> -1, distinguishable from "negative").
CATEGORICAL_ENCODINGS: dict[str, dict[str, int]] = {
    "gender": {"male": 0, "female": 1, "other": 2},
    "urineLeukocytes": {"negative": 0, "positive": 1},
    "urineNitrites": {"negative": 0, "positive": 1},
    "urineBlood": {"negative": 0, "positive": 1},
    "urineProtein": {"negative": 0, "trace": 1, "positive": 2},
    "urineGlucose": {"negative": 0, "trace": 1, "positive": 2},
}


def is_eligible(patient: dict, family_id: str) -> bool:
    spec = FAMILIES[family_id]["eligibility"]
    present = [patient.get(f) is not None for f in spec["fields"]]
    return all(present) if spec["mode"] == "all" else any(present)


def feature_columns(family_id: str) -> list[str]:
    spec = FAMILIES[family_id]
    return [*spec["raw"], *spec["aux"]]
