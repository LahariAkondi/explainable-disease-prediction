from __future__ import annotations

import json
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.conditions import FAMILIES
from app.ml.predict import MODELS_DIR, load_all_models, predict_all
from app.schemas import (
    HealthResponse,
    HistorySyncRequest,
    HistorySyncResponse,
    ModelMetadata,
    ModelMetadataResponse,
    PatientIn,
    PredictResponse,
)

logger = logging.getLogger("healthscan")

MODELS: dict = {}

# The repo's bundled history.json, at the project root (two levels above backend/).
HISTORY_FILE = Path(__file__).resolve().parent.parent.parent / "history.json"


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        MODELS.update(load_all_models())
        logger.info("Loaded %d condition-family models.", len(MODELS))
    except RuntimeError as exc:
        logger.error(str(exc))
    yield
    MODELS.clear()


app = FastAPI(title="HealthScan Explainable Prediction API", lifespan=lifespan)

# Local-demo CORS: the static frontend is served from a different origin/port
# (e.g. a local static server on :3000/:5500) than this API (:8000).
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    allow_credentials=False,
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok" if MODELS else "models_not_loaded", models_loaded=len(MODELS))


@app.post("/predict", response_model=PredictResponse)
def predict(patient: PatientIn) -> PredictResponse:
    if not MODELS:
        raise HTTPException(status_code=503, detail="Models not loaded. Run `python -m app.ml.train` and restart.")
    findings = predict_all(patient.model_dump(), MODELS)
    return PredictResponse(findings=findings)


@app.get("/models/metadata", response_model=ModelMetadataResponse)
def models_metadata() -> ModelMetadataResponse:
    if not MODELS:
        raise HTTPException(status_code=503, detail="Models not loaded. Run `python -m app.ml.train` and restart.")
    entries: list[ModelMetadata] = []
    for family_id in FAMILIES:
        meta_path = Path(MODELS_DIR) / family_id / "metadata.json"
        if not meta_path.exists():
            continue
        entries.append(ModelMetadata(**json.loads(meta_path.read_text())))
    return ModelMetadataResponse(models=entries)


@app.post("/history/sync", response_model=HistorySyncResponse)
def sync_history(payload: HistorySyncRequest) -> HistorySyncResponse:
    """Overwrites the repo's bundled history.json with the caller's current
    browser-local history, so the file on disk matches what's shown in the app."""
    HISTORY_FILE.write_text(json.dumps(payload.entries, indent=2, ensure_ascii=False), encoding="utf-8")
    return HistorySyncResponse(status="ok", count=len(payload.entries))
