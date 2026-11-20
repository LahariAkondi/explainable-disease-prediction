"""
Python port of ../js/rules.js — the original client-side clinical threshold
engine. This is the single source of truth for how synthetic training labels
are derived (see app/ml/dataset.py) and for the offline severity/explanation
text embedded in each trained finding.

Keep this in sync with js/rules.js if the thresholds there ever change.
"""
from __future__ import annotations

from typing import Any, Optional


def _get(p: dict, key: str) -> Optional[float | str]:
    return p.get(key)


def bmi_of(height_cm: Optional[float], weight_kg: Optional[float]) -> Optional[float]:
    if not height_cm or not weight_kg:
        return None
    h = height_cm / 100
    return round((weight_kg / (h * h)) * 10) / 10


def _diabetes(p: dict, findings: list[dict]) -> None:
    g, a1c = _get(p, "fastingGlucose"), _get(p, "hba1c")
    if g is None and a1c is None:
        return

    severity, notes = None, []
    if g is not None:
        if g >= 126:
            severity = "high"
            notes.append(f"fasting glucose {g} mg/dL (≥126 mg/dL)")
        elif g >= 100:
            severity = severity or "moderate"
            notes.append(f"fasting glucose {g} mg/dL (100–125 mg/dL)")
    if a1c is not None:
        if a1c >= 6.5:
            severity = "high"
            notes.append(f"HbA1c {a1c}% (≥6.5%)")
        elif a1c >= 5.7:
            severity = severity or "moderate"
            notes.append(f"HbA1c {a1c}% (5.7–6.4%)")
    if not severity:
        return

    is_diabetes = severity == "high"
    findings.append({
        "id": "diabetes",
        "name": "Diabetes Mellitus (likely)" if is_diabetes else "Prediabetes (borderline blood sugar)",
        "severity": severity,
        "explanation": f"Based on {' and '.join(notes)}, your blood sugar levels are "
                        f"{'in the diabetic range' if is_diabetes else 'above normal, in the prediabetic range'}.",
        "recommendations": [
            "Consult a physician/endocrinologist for confirmatory testing and a treatment plan.",
            "Reduce intake of refined sugar and processed carbohydrates.",
            "Engage in at least 30 minutes of moderate physical activity most days.",
            "Monitor blood glucose regularly and get periodic HbA1c checks.",
        ] if is_diabetes else [
            "Adopt a low-sugar, high-fiber diet and increase physical activity.",
            "Recheck fasting glucose / HbA1c in 3–6 months.",
            "Maintain a healthy body weight to reduce diabetes risk.",
        ],
    })


def _hypertension(p: dict, findings: list[dict]) -> None:
    s, d = _get(p, "systolic"), _get(p, "diastolic")
    if s is None and d is None:
        return

    severity, label = None, None
    if (s is not None and s >= 140) or (d is not None and d >= 90):
        severity, label = "high", "Hypertension (Stage 2)"
    elif (s is not None and s >= 130) or (d is not None and d >= 80):
        severity, label = "moderate", "Hypertension (Stage 1)"
    elif s is not None and s >= 120 and (d is None or d < 80):
        severity, label = "info", "Elevated Blood Pressure"
    if not severity:
        return

    findings.append({
        "id": "hypertension",
        "name": label,
        "severity": severity,
        "explanation": f"Blood pressure reading{f' of {s}/{d} mmHg' if s is not None and d is not None else ''} "
                        f"is above the normal range (<120/80 mmHg).",
        "recommendations": [
            "Reduce salt/sodium intake and limit processed foods.",
            "Monitor blood pressure regularly at home.",
            "Maintain a healthy weight and exercise regularly.",
            "Limit alcohol and avoid smoking.",
            "Consult a physician promptly — Stage 2 hypertension may need medication."
            if severity == "high" else "Recheck BP periodically and consult a doctor if it stays elevated.",
        ],
    })


def _bmi(p: dict, findings: list[dict]) -> None:
    bmi = bmi_of(_get(p, "height"), _get(p, "weight"))
    if bmi is None:
        return

    if bmi >= 30:
        findings.append({
            "id": "obesity", "name": "Obesity", "severity": "moderate",
            "explanation": f"BMI is {bmi} kg/m² (≥30), which falls in the obese range and raises risk "
                            f"for diabetes, heart disease, and joint problems.",
            "recommendations": [
                "Adopt a calorie-controlled, balanced diet.",
                "Increase physical activity gradually with a structured plan.",
                "Consult a physician or dietitian for a personalized weight-management plan.",
            ],
        })
    elif bmi >= 25:
        findings.append({
            "id": "overweight", "name": "Overweight", "severity": "info",
            "explanation": f"BMI is {bmi} kg/m² (25–29.9), which is above the healthy range.",
            "recommendations": ["Increase physical activity.", "Moderate portion sizes and reduce processed food intake."],
        })
    elif bmi < 18.5:
        findings.append({
            "id": "underweight", "name": "Underweight", "severity": "info",
            "explanation": f"BMI is {bmi} kg/m² (<18.5), which is below the healthy range.",
            "recommendations": ["Increase intake of nutrient-dense, calorie-rich foods.", "Consult a physician to rule out underlying causes."],
        })


def _lipids(p: dict, findings: list[dict]) -> None:
    tc, hdl, ldl, tg = _get(p, "totalCholesterol"), _get(p, "hdl"), _get(p, "ldl"), _get(p, "triglycerides")
    if tc is None and hdl is None and ldl is None and tg is None:
        return

    issues = []
    if tc is not None:
        if tc >= 240:
            issues.append(f"total cholesterol {tc} mg/dL (high, ≥240)")
        elif tc >= 200:
            issues.append(f"total cholesterol {tc} mg/dL (borderline, 200–239)")
    if ldl is not None:
        if ldl >= 160:
            issues.append(f"LDL {ldl} mg/dL (high, ≥160)")
        elif ldl >= 130:
            issues.append(f"LDL {ldl} mg/dL (borderline, 130–159)")
    if tg is not None:
        if tg >= 200:
            issues.append(f"triglycerides {tg} mg/dL (high, ≥200)")
        elif tg >= 150:
            issues.append(f"triglycerides {tg} mg/dL (borderline, 150–199)")
    hdl_threshold = 50 if _get(p, "gender") == "female" else 40
    if hdl is not None and hdl < hdl_threshold:
        issues.append(f"HDL {hdl} mg/dL (low, <{hdl_threshold})")

    if not issues:
        return
    severity = "moderate" if any("high" in i for i in issues) else "info"

    findings.append({
        "id": "dyslipidemia", "name": "Dyslipidemia (abnormal cholesterol/lipid profile)", "severity": severity,
        "explanation": f"Lipid panel shows: {'; '.join(issues)}. This pattern is associated with increased cardiovascular risk.",
        "recommendations": [
            "Reduce saturated fat, trans fat, and fried food intake.",
            "Increase fiber intake (fruits, vegetables, whole grains).",
            "Exercise regularly to raise HDL and lower triglycerides.",
            "Consult a physician regarding statin therapy if levels remain high.",
        ],
    })


def _anemia(p: dict, findings: list[dict]) -> None:
    hb = _get(p, "hemoglobin")
    if hb is None:
        return
    threshold = 12 if _get(p, "gender") == "female" else 13
    if hb >= threshold:
        return
    severity = "high" if hb < 8 else "moderate"

    findings.append({
        "id": "anemia", "name": "Severe Anemia" if severity == "high" else "Anemia", "severity": severity,
        "explanation": f"Hemoglobin is {hb} g/dL, below the normal threshold of {threshold} g/dL for "
                        f"{'women' if _get(p, 'gender') == 'female' else 'men'}.",
        "recommendations": [
            "Increase iron-rich foods (leafy greens, legumes, red meat, fortified cereals).",
            "Pair iron-rich foods with vitamin C to improve absorption.",
            "Seek prompt medical evaluation — severe anemia may need urgent treatment."
            if severity == "high" else "Consult a physician for further tests (iron studies, B12, folate) if levels persist.",
        ],
    })


def _liver(p: dict, findings: list[dict]) -> None:
    sgot, sgpt, bili = _get(p, "sgot"), _get(p, "sgpt"), _get(p, "bilirubin")
    if sgot is None and sgpt is None and bili is None:
        return

    issues = []
    if sgot is not None and sgot > 40:
        issues.append(f"SGOT/AST {sgot} U/L (normal ≤40)")
    if sgpt is not None and sgpt > 41:
        issues.append(f"SGPT/ALT {sgpt} U/L (normal ≤41)")
    if bili is not None and bili > 1.2:
        issues.append(f"total bilirubin {bili} mg/dL (normal ≤1.2)")
    if not issues:
        return

    severity = "high" if ((sgot or 0) > 120 or (sgpt or 0) > 120 or (bili or 0) > 3) else "moderate"
    findings.append({
        "id": "liver", "name": "Liver Dysfunction (possible hepatitis / fatty liver)", "severity": severity,
        "explanation": f"Liver panel shows abnormal values: {'; '.join(issues)}. This can indicate liver "
                        f"inflammation, fatty liver, or hepatitis.",
        "recommendations": [
            "Avoid alcohol and hepatotoxic medications until evaluated.",
            "Consult a physician for further tests (viral hepatitis panel, liver ultrasound).",
            "Maintain a healthy weight and balanced diet to reduce fatty liver risk.",
        ],
    })


def _thyroid(p: dict, findings: list[dict]) -> None:
    tsh = _get(p, "tsh")
    if tsh is None:
        return
    if tsh > 4.0:
        findings.append({
            "id": "hypothyroid", "name": "Hypothyroidism (likely)", "severity": "high" if tsh > 10 else "moderate",
            "explanation": f"TSH is {tsh} mIU/L, above the normal range (0.4–4.0 mIU/L), suggesting an underactive thyroid.",
            "recommendations": [
                "Consult a physician/endocrinologist for confirmatory tests (free T4) and treatment.",
                "Report symptoms like fatigue, weight gain, or cold intolerance to your doctor.",
            ],
        })
    elif tsh < 0.4:
        findings.append({
            "id": "hyperthyroid", "name": "Hyperthyroidism (likely)", "severity": "moderate",
            "explanation": f"TSH is {tsh} mIU/L, below the normal range (0.4–4.0 mIU/L), suggesting an overactive thyroid.",
            "recommendations": [
                "Consult a physician/endocrinologist for confirmatory tests (free T4/T3) and treatment.",
                "Report symptoms like palpitations, weight loss, or heat intolerance to your doctor.",
            ],
        })


def _uti(p: dict, findings: list[dict]) -> None:
    leuko = _get(p, "urineLeukocytes") == "positive"
    nitrites = _get(p, "urineNitrites") == "positive"
    pus_val = _get(p, "urinePusCells")
    pus = pus_val is not None and pus_val > 5
    if not (leuko or nitrites or pus):
        return

    signs = []
    if leuko:
        signs.append("leukocytes positive")
    if nitrites:
        signs.append("nitrites positive")
    if pus:
        signs.append(f"pus cells {pus_val}/HPF (elevated, normal ≤5)")

    findings.append({
        "id": "uti", "name": "Urinary Tract Infection (possible)", "severity": "moderate" if nitrites else "info",
        "explanation": f"Urinalysis shows {', '.join(signs)}, which is commonly associated with a urinary tract infection.",
        "recommendations": [
            "Drink plenty of water.",
            "Consult a physician — a urine culture and antibiotics may be needed.",
            "Avoid holding urine for long periods.",
        ],
    })


def _kidney(p: dict, findings: list[dict]) -> None:
    protein = _get(p, "urineProtein") == "positive"
    blood = _get(p, "urineBlood") == "positive"
    if not (protein or blood):
        return

    signs = []
    if protein:
        signs.append("protein positive (proteinuria)")
    if blood:
        signs.append("blood positive (hematuria)")

    findings.append({
        "id": "kidney", "name": "Possible Kidney Involvement", "severity": "moderate" if protein else "info",
        "explanation": f"Urinalysis shows {', '.join(signs)}. This can be a sign of kidney irritation, infection, "
                        f"or, if persistent, kidney disease — especially in combination with diabetes or hypertension.",
        "recommendations": [
            "Consult a physician for further kidney function tests (serum creatinine, eGFR).",
            "Keep blood sugar and blood pressure well controlled, as both affect kidney health.",
            "Stay well hydrated unless advised otherwise by a doctor.",
        ],
    })


def _glycosuria(p: dict, findings: list[dict]) -> None:
    if _get(p, "urineGlucose") != "positive":
        return
    findings.append({
        "id": "glycosuria", "name": "Glycosuria (glucose in urine)", "severity": "moderate",
        "explanation": "Glucose detected in urine, which typically occurs when blood sugar is significantly "
                        "elevated and can support a diabetes diagnosis.",
        "recommendations": [
            "Get a fasting blood glucose and HbA1c test if not already done.",
            "Consult a physician for evaluation.",
        ],
    })


SEVERITY_ORDER = {"high": 0, "moderate": 1, "info": 2, "ok": 3}

NORMAL_FINDING = {
    "id": "normal", "name": "No abnormalities detected", "severity": "ok",
    "explanation": "Based on the values provided, all parameters fall within typical reference ranges.",
    "recommendations": [
        "Maintain a balanced diet and regular physical activity.",
        "Continue routine health check-ups.",
        "Provide more test results for a more complete screening.",
    ],
}

# Ordered so dataset.py / conditions.py can map each rule block to a family id.
RULE_FUNCS = [
    ("diabetes", _diabetes),
    ("hypertension", _hypertension),
    ("bmi_status", _bmi),
    ("dyslipidemia", _lipids),
    ("anemia", _anemia),
    ("liver", _liver),
    ("thyroid", _thyroid),
    ("uti", _uti),
    ("kidney", _kidney),
    ("glycosuria", _glycosuria),
]


def detect(p: dict[str, Any]) -> list[dict]:
    """Direct Python port of HealthRules.detect() in js/rules.js."""
    findings: list[dict] = []
    for _family_id, fn in RULE_FUNCS:
        fn(p, findings)

    if not findings:
        findings.append(dict(NORMAL_FINDING))

    findings.sort(key=lambda f: SEVERITY_ORDER[f["severity"]])
    return findings
