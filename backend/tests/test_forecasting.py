from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.app.services.chronos_service import ChronosModelManager
from backend.app.services.evaluation_service import HistoricalEvaluationService
from backend.app.services.market_data import BinanceMarketDataService
from backend.app.services.pelt_service import detect_market_regime_pelt


def test_pelt_regime_detection_synthetic():
    # Bullish trend then bearish shift
    closes = [100.0 + i * 0.8 for i in range(96)] + [176.8 - i * 0.9 for i in range(72)]
    timestamps = [f"2026-12-{1 + i // 24:02d}T{i % 24:02d}:00:00+00:00" for i in range(len(closes))]
    res = detect_market_regime_pelt(closes, timestamps)
    assert res.regime in ("bull", "bear", "neutral")
    assert res.regime_duration_hours > 0


@pytest.mark.parametrize("symbol", ["BTCUSDT", "ETHUSDT", "SOLUSDT"])
def test_chronos2_and_chronos3_live_inference_and_backtest(symbol: str):
    market = BinanceMarketDataService()
    candles = asyncio.run(market.get_klines(symbol, interval="1h", limit=260))
    assert len(candles) >= 240

    closes = [c["close"] for c in candles]
    timestamps = [c["timestamp"] for c in candles]
    regime = detect_market_regime_pelt(closes[-200:], timestamps[-200:]).to_dict()

    manager = ChronosModelManager()
    evaluator = HistoricalEvaluationService(manager)

    for model_key in ("chronos-2", "chronos-3"):
        forecast = manager.forecast(symbol, model_key, candles, regime)
        assert forecast["symbol"] == symbol
        assert forecast["horizonHours"] == 24
        assert len(forecast["prediction"]) == 24
        assert len(forecast["timestamps"]) == 24
        assert len(forecast["quantiles"]["low"]) == 24
        assert len(forecast["quantiles"]["high"]) == 24
        for lo, med, hi in zip(
            forecast["quantiles"]["low"],
            forecast["prediction"],
            forecast["quantiles"]["high"],
        ):
            assert 0 < lo <= med <= hi

        eval_res = evaluator.evaluate_model(symbol, model_key, candles, n_windows=2)
        assert eval_res["windowsEvaluated"] == 2
        assert eval_res["mae"] >= 0
        assert eval_res["rmse"] >= 0
        assert 0.0 <= eval_res["directionalAccuracyPct"] <= 100.0
