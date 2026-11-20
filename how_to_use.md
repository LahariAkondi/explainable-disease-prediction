# How to Use HealthScan

This project has two parts that both need to be running at the same time:

1. **Backend** — a Python (FastAPI) server that trains and serves the ML models with SHAP/LIME explanations.
2. **Frontend** — a static HTML/CSS/JS site that you serve locally and open in a browser.

Follow the steps in order. Both parts must stay running in their own terminal windows while you use the app.

## Prerequisites

- Python 3.11+ installed
- A modern browser (Chrome or Edge recommended)

## Step 0 — Make sure the ports are free

`uvicorn` (port 8000) and the frontend server (port 5500) will fail to start with a `WinError 10048` / "address already in use" error if a previous run is still holding the port — e.g. you closed the terminal window without pressing `Ctrl+C`, so the process kept running in the background.

Before starting either server, check and clear each port in PowerShell:

```powershell
# Check what's listening on port 8000 (backend) — repeat with 5500 for the frontend
Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue | Select-Object LocalPort,OwningProcess

# Identify the process before killing it (swap in the OwningProcess PID from above)
Get-Process -Id <PID>

# Kill it
Stop-Process -Id <PID> -Force
```

Or, to find-and-kill in one line:

```powershell
Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

If the command returns nothing, the port is already free and you can skip straight to Step 1.

## Step 1 — Start the backend

Open a terminal in the project folder and run:

```
cd backend
python -m venv .venv
```

Activate the virtual environment:

```
.venv\Scripts\Activate.ps1        # Windows PowerShell
source .venv/bin/activate         # macOS / Linux
```

Install dependencies and train the models (**only needed once**, or after pulling code changes to the model/rules logic):

```
pip install -r requirements.txt
python -m app.ml.train
```

This trains 10 condition classifiers and writes them to `backend/app/models/` — it takes a minute or two and prints an accuracy line per model when done.

Start the API server:

```uvicorn app.main:app --port 8000

```

Leave this terminal running. Verify it's up by opening **http://127.0.0.1:8000/health** in a browser — you should see `{"status":"ok","models_loaded":10}`.

## Step 2 — Serve the frontend

**Do not open the HTML files by double-clicking them.** Opening a page directly from disk (a `file://...` URL) silently breaks the app — browsers block the `fetch()` calls the app uses to reach the backend and to load `history.json`, with no visible error. You must serve the folder over a local HTTP server.

Open a **second** terminal in the project's root folder (not `backend/`) and run:

```
python -m http.server 5500
```

(or `npx serve .` if you have Node installed — any static file server works, just note the port it uses).

Leave this terminal running too.

## Step 3 — Open the app

In your browser, go to:

```
http://127.0.0.1:5500/login.html
```

Sign in with one of the demo accounts (hardcoded in `js/auth.js`, not real authentication):

| Username | Password   |
|----------|------------|
| `admin`  | `admin123` |
| `lahari` | `admin123` |

You should land on the **New Assessment** page with a green **"Explainable ML backend: connected"** badge near the top. If it's red/offline, double-check Step 1 — the app still works without the backend, but falls back to a simpler rule-based engine with no SHAP/LIME charts.

## About the demo data / `history.json`

The repo ships with `history.json` — a set of sample patient assessments so the app isn't empty on first use.

**Important:** this file is only ever read **once**, the very first time a browser opens the app with no existing local data. After that, all history lives in the browser's `localStorage`, not the file. This means:

- If you edit `history.json` later, browsers that already loaded the app once won't automatically pick up the changes.
- To force a refresh **from** the file, go to the **History** or **Patient Management** page and click **"Reload Data"**. This overwrites whatever is currently saved in that browser with the current contents of `history.json` — use it when you want to reset to the bundled demo set.
- This reload (and the initial seed) both require the page to be served over `http://`, per Step 2 — it will fail with an explanatory popup (not silently) under `file://`.

Nothing here touches a real database — it's all local to the browser you're using, unless you explicitly sync it out (next section).

### Saving your changes back into `history.json`

New assessments, manual patient adds, edits, and deletes only ever update the browser's `localStorage` — a webpage has no way to write to a file on disk directly. To persist what you see in the app back into the actual `history.json` file in the repo, go to the **History** or **Patient Management** page and click **"Sync to history.json"**.

This sends everything currently in this browser's local history to the backend (which does have filesystem access) and has it overwrite `history.json`. Requires the backend to be running (Step 1) — it's the opposite direction of "Reload Data", and like it, fully replaces the target rather than merging.

## Pages

| Page | URL | What it does |
|---|---|---|
| New Assessment | `index.html` | Enter patient vitals/labs, get an ML prediction with SHAP/LIME explanation charts |
| Dashboard | `dashboard.html` | Charts/stats summarizing everything in local history |
| Patient Management | `patients.html` | Patients grouped by name across visits; edit, delete, or manually add a patient record |
| History | `history.html` | Every saved assessment, newest first; download PDF, delete, or reload demo data |
| Model Performance | `model-performance.html` | Accuracy/F1 per trained model (requires the backend to be running) |
| Settings | `settings.html` | Account info, backend URL override, export/clear local data (not linked in the nav, but still reachable directly) |

## Stopping everything

Press `Ctrl+C` in each terminal (backend and frontend server) to stop them. Your saved history stays in the browser's `localStorage` even after both servers are stopped — it'll still be there next time you start them back up, as long as you use the same browser.

## Troubleshooting

- **History/Patient Management pages look empty, or "Reload Data" seems to do nothing:** you're almost certainly opening the page via `file://` instead of `http://127.0.0.1:5500/...`. See Step 2.
- **"Explainable ML backend: offline" badge / no SHAP/LIME charts:** the backend isn't running or crashed. Check the backend terminal for errors; make sure you ran `python -m app.ml.train` at least once before starting `uvicorn`.
- **Model Performance page shows "Backend unreachable":** same as above — that page needs live data from the backend, there's no offline fallback for it.
- **Retraining from scratch:** delete `backend/app/models/` and re-run `python -m app.ml.train`.
