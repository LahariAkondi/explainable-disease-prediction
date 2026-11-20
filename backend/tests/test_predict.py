import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["models_loaded"] == 10


def test_predict_diabetic_profile(client):
    res = client.post("/predict", json={
        "age": 55, "gender": "male", "fastingGlucose": 180, "hba1c": 8.2,
        "systolic": 152, "diastolic": 96,
    })
    assert res.status_code == 200
    findings = res.json()["findings"]
    ids = {f["id"] for f in findings}
    assert "diabetes" in ids
    assert "hypertension" in ids

    diabetes = next(f for f in findings if f["id"] == "diabetes")
    assert diabetes["severity"] == "high"
    assert len(diabetes["shap"]) > 0
    assert len(diabetes["lime"]) > 0
    assert 0.0 <= diabetes["probability"] <= 1.0


def test_predict_normal_profile(client):
    res = client.post("/predict", json={
        "age": 30, "gender": "female", "fastingGlucose": 88, "hba1c": 5.1,
        "systolic": 112, "diastolic": 72, "hemoglobin": 13.2, "tsh": 2.0,
        "height": 165, "weight": 60,
    })
    assert res.status_code == 200
    findings = res.json()["findings"]
    assert len(findings) == 1
    assert findings[0]["id"] == "normal"
    assert findings[0]["severity"] == "ok"


def test_predict_mostly_missing_fields(client):
    res = client.post("/predict", json={"age": 40, "gender": "male"})
    assert res.status_code == 200
    findings = res.json()["findings"]
    assert isinstance(findings, list)
    assert len(findings) >= 1
