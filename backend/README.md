# HealthScan Explainable Prediction API

A local FastAPI backend that trains a scikit-learn classifier per condition
family and explains each prediction with real **SHAP** and **LIME**
feature-attribution values. The static frontend (`../index.html`) calls this
API's `/predict` endpoint instead of running the old client-side rule engine
directly, falling back to the rule engine only if this API is unreachable.

## ⚠️ Important limitation — read before trusting the numbers

**The models are trained entirely on synthetically generated patient
records, not real clinical data.** There is no real medical dataset in this
project. Labels come from applying the same clinical reference-range rules
that were previously hardcoded in `../js/rules.js` (now ported to
`app/rules.py`) to ~20,000 sampled synthetic patient profiles, with a small
amount of random label noise added so the models learn a smoothed decision
boundary rather than a lookup table.

Held-out accuracy (79–93% depending on condition, printed by `train.py`) is
therefore a measure of how well each model reproduces the rule-derived
labels under realistic missing-data patterns — **not** a claim about real
diagnostic performance. The SHAP/LIME explanations are mathematically
genuine explanations of what these models learned, but what they learned is
a proxy for hand-authored thresholds, not real-world clinical outcomes.

**This is a local/educational demo only. Never use it for actual medical
decisions.**

## Setup

```
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1        # Windows PowerShell
pip install -r requirements.txt
```

## Train the models (required once, before first run)

```
python -m app.ml.train
```

This generates the synthetic dataset in memory, trains 10 `RandomForestClassifier`
models (one per condition family), and writes artifacts to `app/models/`
(gitignored — regenerate any time with the command above; pass `--seed` for
reproducibility or `--n` to change the synthetic sample size).

## Run the API

```
uvicorn app.main:app --reload --port 8000
```

- `GET /health` → `{"status": "ok", "models_loaded": 10}`
- `POST /predict` → body shaped like `collectPatient()`'s output in `../js/app.js`; returns
  `{"findings": [{id, name, severity, probability, explanation, recommendations, shap: [...], lime: [...]}]}`
- Interactive docs at `http://127.0.0.1:8000/docs`

CORS is open (`allow_origins=["*"]`) since this is a local demo — the static
frontend must be served via a local static server (e.g. `npx serve .` or
`python -m http.server 5500` from the repo root), not opened as a `file://`
URL, so `fetch()` requests have a real origin.

## Tests

```
pytest
```

## Condition families

`diabetes`, `hypertension`, `bmi_status`, `dyslipidemia`, `anemia`, `liver`,
`thyroid`, `uti`, `kidney`, `glycosuria` — one classifier each, registered in
`app/conditions.py`. Each family's *label* is always derived only from the
clinically-authoritative fields its original rule used; a few auxiliary
context features (age, gender, BMI, etc.) are mixed into the model's input
only, so SHAP/LIME have more than one trivial feature to attribute to.
`glycosuria` is an intentional exception with no auxiliary features — a
single categorical signal, so its explanations will show one dominant
feature by design.
