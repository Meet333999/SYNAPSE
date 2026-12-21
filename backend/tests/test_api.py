from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.app.main import app


def test_health_and_models_endpoints():
    with TestClient(app) as client:
        r_health = client.get("/health")
        assert r_health.status_code == 200
        body = r_health.json()
        assert body["status"] == "ok"
        assert "chronos-2" in body["availableModels"]
        assert "chronos-3" in body["availableModels"]

        r_models = client.get("/api/v1/models")
        assert r_models.status_code == 200
        keys = {m["key"] for m in r_models.json()["models"]}
        assert keys == {"chronos-2", "chronos-3"}


def test_forecast_and_compare_api_endpoints():
    with TestClient(app) as client:
        r_klines = client.get("/api/v1/market/klines/BTCUSDT?interval=1h&limit=168")
        assert r_klines.status_code == 200
        kdata = r_klines.json()
        assert kdata["symbol"] == "BTCUSDT"
        assert kdata["count"] == 168
        assert kdata["regime"]["regime"] in ("bull", "bear", "neutral")

        r_f = client.post(
            "/api/v1/forecast",
            json={"symbol": "BTCUSDT", "model": "chronos-3", "include_backtest": False},
        )
        assert r_f.status_code == 200
        fdata = r_f.json()
        assert len(fdata["prediction"]) == 24
        assert fdata["modelKey"] == "chronos-3"

        r_legacy = client.post("/predict", json={"symbol": "ETHUSDT"})
        assert r_legacy.status_code == 200
        assert len(r_legacy.json()["prediction"]) == 24

        r_cmp = client.post(
            "/api/v1/forecast/compare",
            json={"symbol": "SOLUSDT", "include_backtest": True, "n_windows": 2},
        )
        assert r_cmp.status_code == 200
        cdata = r_cmp.json()
        assert len(cdata["chronos2"]["prediction"]) == 24
        assert len(cdata["chronos3"]["prediction"]) == 24
        assert cdata["chronos2"]["evaluation"]["windowsEvaluated"] == 2
        assert cdata["chronos3"]["evaluation"]["windowsEvaluated"] == 2
