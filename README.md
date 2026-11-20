# HealthScan

A health screening website. Users enter patient details and test results (blood glucose,
blood pressure, lipid profile, liver panel, thyroid, urinalysis, etc.), and the site flags
possible conditions with an explanation and recommendations. Results can be downloaded as
a PDF.

**This is an educational screening tool, not a medical diagnosis.**

## Explainable ML predictions (SHAP / LIME)

Predictions are served by a local Python backend (`backend/`) — one trained scikit-learn
classifier per condition, with genuine **SHAP** and **LIME** feature-attribution
explanations computed for each result. On the results page, every finding has a
"Why this result? ▾" toggle showing SHAP and LIME bar charts of which inputs pushed that
result up or down, plus a plain-English summary of the top contributor.

The backend is trained on **synthetic, rule-derived data** (there's no real clinical
dataset available) — see `backend/README.md` for the full explanation and its
limitations before treating any output as more than a demo.

If the backend isn't running, the frontend automatically falls back to the original
client-side rule engine (`js/rules.js`) so the site still works — just without SHAP/LIME
charts, shown via an on-page notice.

## Login

A simple sign-in gate sits in front of the app (`login.html`). It's a soft, client-side
gate only — not real security, since the credentials live in `js/auth.js` in plain
sight. Accounts (both admin):

| Username | Password   |
|----------|------------|
| `admin`  | `admin123` |
| `lahari` | `admin123` |

## Prediction history

Every submitted assessment (including its SHAP/LIME data) is saved automatically to the
browser's **local storage** — no file to connect, no server, no database. The History
page lists past records, each expandable with its findings (including their SHAP/LIME
charts), a **Download PDF**, and a **Delete** action.

Records live only in the browser/device where they were created — clearing site data (or
switching browsers) starts a fresh history. On first load, if local storage is empty, the
app seeds itself once from the bundled `history.json` so the demo records aren't lost.

## Tech stack

- **Frontend:** plain HTML, CSS, and JavaScript, no build step. PDF generation uses
  [jsPDF](https://github.com/parallax/jsPDF) and charts use [Chart.js](https://www.chartjs.org/),
  both loaded from a CDN.
- **Backend:** [FastAPI](https://fastapi.tiangolo.com/) + [scikit-learn](https://scikit-learn.org/)
  + [shap](https://shap.readthedocs.io/) + [lime](https://github.com/marcotcr/lime). See
  `backend/README.md`.

## Project structure

```
index.html        Assessment form + results page
login.html         Sign-in page
history.html        Past assessments page
css/style.css        Styling
js/rules.js          Disease-detection rule engine (also the offline fallback)
js/explain.js         SHAP/LIME chart rendering (Chart.js)
js/app.js               Form handling, backend API calls, rendering, PDF export
js/history.js             History page logic
js/auth.js                 Hardcoded login + session (localStorage)
js/storage.js                 History read/write, backed by localStorage
js/pdf.js                          Shared PDF report generator
js/util.js                           Small helpers (HTML escaping)
backend/                               FastAPI + ML backend — see backend/README.md
```

## Run locally

1. **Start the backend** (required for SHAP/LIME explanations — see `backend/README.md`
   for full setup):
   ```
   cd backend
   python -m venv .venv
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   python -m app.ml.train
   uvicorn app.main:app --reload --port 8000
   ```
2. **Serve the frontend** from the repo root with any static server (needed for `fetch()`
   calls — to the backend, and to seed history from the bundled `history.json` — which
   browsers block from a `file://` URL):
   ```
   npx serve .
   ```
   or
   ```
   python -m http.server 5500
   ```
3. Open the printed local URL, sign in, and submit an assessment.

Without the backend running, the site still works via the offline rule-based fallback —
you just won't see SHAP/LIME charts.

## Deploy to GitHub Pages

GitHub Pages only serves static files, so the ML backend can't run there — deploying the
frontend alone means it will always use the offline rule-based fallback with no
SHAP/LIME charts, unless you also host `backend/` somewhere reachable and point
`window.HEALTHSCAN_API_BASE` (see `js/app.js`) at it.

1. Push this project to a GitHub repository.
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`.
4. Choose the branch (e.g. `main`) and folder `/ (root)`, then **Save**.
5. GitHub will publish the site at `https://<username>.github.io/<repo-name>/` within a
   minute or two.

## Extending the rules

Client-side fallback logic lives in `js/rules.js`; the backend's `backend/app/rules.py`
is a direct Python port used both as the offline-fallback source of truth and as the
labeling function for training data (see `backend/README.md`). Each rule reads from the
`patient` object and pushes a finding (`name`, `severity`, `explanation`,
`recommendations`) when triggered, and is skipped automatically if its required inputs
are missing. To add a new condition: add the rule to both `js/rules.js` and
`backend/app/rules.py`, register it in `backend/app/conditions.py`, wire any new input
fields into `index.html` and `collectPatient()` in `js/app.js`, then retrain with
`python -m app.ml.train`.
