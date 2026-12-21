from __future__ import annotations

import asyncio
import hmac
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .core.config import (
    ALL_TRACKED_SYMBOLS,
    BACKEND_API_SECRET,
    CONTEXT_LENGTH,
    CORS_ORIGINS,
    INFERENCE_TIMEOUT_SECONDS,
    INITIAL_SYMBOLS,
    PREDICTION_LENGTH,
)
from .schemas import CompareModelsRequest, EvaluateRequest, ForecastRequest, LegacyPredictRequest
from .services.chronos_service import ChronosModelManager, ModelKey, get_model_specs
from .services.evaluation_service import HistoricalEvaluationService
from .services.market_data import BinanceMarketDataService, normalize_symbol
from .services.pelt_service import detect_market_regime_pelt

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

market_service = BinanceMarketDataService()
chronos_manager = ChronosModelManager()
evaluation_service = HistoricalEvaluationService(chronos_manager)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await market_service.start()
    yield
    await market_service.stop()


app = FastAPI(
    title="SYNAPSE 2.0 Forecasting & Market Data Service",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def require_backend_secret(
    x_synapse_key: str | None = Header(default=None, alias="X-SYNAPSE-Key"),
) -> None:
    """Optional shared-secret guard for compute-heavy POST endpoints when BACKEND_API_SECRET is configured."""
    if not BACKEND_API_SECRET:
        return
    if not x_synapse_key or not hmac.compare_digest(x_synapse_key.strip(), BACKEND_API_SECRET):
        raise HTTPException(status_code=401, detail="Unauthorized: invalid or missing X-SYNAPSE-Key")


@app.get("/")
def root_probe() -> dict[str, str]:
    return {"status": "ok", "service": "SYNAPSE 2.0 Forecasting Backend"}


@app.get("/health")
def health() -> dict[str, Any]:
    specs = get_model_specs()
    return {
        "status": "ok",
        "service": "SYNAPSE 2.0 Backend",
        "device": chronos_manager.device,
        "loadedModels": chronos_manager.get_loaded_models(),
        "availableModels": {
            k: {
                "modelId": v.model_id,
                "displayName": v.display_name,
                "generation": v.generation,
                "parameters": v.parameters,
                "attribution": v.attribution,
            }
            for k, v in specs.items()
        },
        "marketStream": market_service.get_status(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/v1/models")
def list_models() -> dict[str, Any]:
    specs = get_model_specs()
    return {
        "models": [
            {
                "key": spec.key,
                "modelId": spec.model_id,
                "displayName": spec.display_name,
                "generation": spec.generation,
                "parameters": spec.parameters,
                "architecture": spec.architecture,
                "attribution": spec.attribution,
                "contextHours": CONTEXT_LENGTH,
                "horizonHours": PREDICTION_LENGTH,
                "loaded": spec.key in chronos_manager.get_loaded_models(),
            }
            for spec in specs.values()
        ]
    }


@app.get("/api/v1/market/status")
def market_status() -> dict[str, Any]:
    return market_service.get_status()


@app.get("/api/v1/market/tickers")
async def market_tickers() -> dict[str, Any]:
    return {
        "connected": market_service.connected,
        "initialSymbols": INITIAL_SYMBOLS,
        "trackedSymbols": ALL_TRACKED_SYMBOLS,
        "tickers": list(market_service.tickers.values()),
        "lastMessageAt": market_service.last_message_at,
    }


@app.get("/api/v1/market/pairs")
async def market_pairs() -> dict[str, Any]:
    try:
        pairs = await market_service.get_supported_usdt_pairs()
        return {"count": len(pairs), "pairs": pairs}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Binance market pairs unavailable: {exc}") from exc


@app.get("/api/v1/market/klines/{symbol}")
async def market_klines(
    symbol: str,
    interval: str = Query(default="1h"),
    limit: int = Query(default=168, ge=10, le=1000),
) -> dict[str, Any]:
    clean = normalize_symbol(symbol)
    try:
        candles = await market_service.get_klines(clean, interval=interval, limit=limit)
        closes = [c["close"] for c in candles]
        timestamps = [c["timestamp"] for c in candles]
        regime = detect_market_regime_pelt(closes, timestamps).to_dict()
        return {
            "symbol": clean,
            "interval": interval,
            "count": len(candles),
            "candles": candles,
            "regime": regime,
        }
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch Binance klines: {exc}") from exc


@app.websocket("/ws/market")
async def ws_market(websocket: WebSocket) -> None:
    await market_service.register_client(websocket)
    try:
        while True:
            # Keep connection alive; ignore ping/text frames from client
            await websocket.receive_text()
    except WebSocketDisconnect:
        market_service.unregister_client(websocket)
    except Exception:
        market_service.unregister_client(websocket)


async def _run_forecast_with_fallback(symbol: str, model_key: ModelKey) -> dict[str, Any]:
    clean = normalize_symbol(symbol)
    try:
        # Fetch 200h so PELT has full context and Chronos uses latest 168h
        candles = await market_service.get_klines(clean, interval="1h", limit=200)
        closes = [c["close"] for c in candles]
        timestamps = [c["timestamp"] for c in candles]
        regime = detect_market_regime_pelt(closes, timestamps).to_dict()
        result = await asyncio.wait_for(
            asyncio.to_thread(
                chronos_manager.forecast,
                clean,
                model_key,
                candles,
                regime,
            ),
            timeout=INFERENCE_TIMEOUT_SECONDS,
        )
        # Include recent historical closes for unified chart rendering
        hist = candles[-72:]
        result["history"] = [
            {
                "timestamp": c["timestamp"],
                "open": c["open"],
                "high": c["high"],
                "low": c["low"],
                "close": c["close"],
                "volume": c["volume"],
            }
            for c in hist
        ]
        return result
    except asyncio.TimeoutError as exc:
        logger.warning("Forecast timed out for %s (%s)", clean, model_key)
        stale = chronos_manager.get_last_valid_forecast(clean, model_key)
        if stale:
            stale["staleReason"] = f"Inference exceeded {INFERENCE_TIMEOUT_SECONDS:.0f}s timeout"
            return stale
        raise HTTPException(status_code=504, detail=f"Forecast timed out for {clean}") from exc
    except Exception as exc:
        logger.warning("Forecast failed for %s (%s): %s", clean, model_key, exc)
        stale = chronos_manager.get_last_valid_forecast(clean, model_key)
        if stale:
            stale["staleReason"] = str(exc)
            return stale
        raise HTTPException(status_code=503, detail=f"Forecasting unavailable for {clean}: {exc}") from exc


@app.post("/api/v1/forecast", dependencies=[Depends(require_backend_secret)])
async def generate_forecast(req: ForecastRequest) -> dict[str, Any]:
    result = await _run_forecast_with_fallback(req.symbol, req.model)
    if req.include_backtest:
        clean = normalize_symbol(req.symbol)
        try:
            candles = await market_service.get_klines(clean, interval="1h", limit=260)
            result["evaluation"] = await asyncio.wait_for(
                asyncio.to_thread(
                    evaluation_service.evaluate_model,
                    clean,
                    req.model,
                    candles,
                    3,
                ),
                timeout=INFERENCE_TIMEOUT_SECONDS,
            )
        except Exception as exc:
            result["evaluationError"] = str(exc)
    return result


@app.post("/api/v1/forecast/compare", dependencies=[Depends(require_backend_secret)])
async def compare_forecast_models(req: CompareModelsRequest) -> dict[str, Any]:
    clean = normalize_symbol(req.symbol)
    try:
        candle_limit = max(200, CONTEXT_LENGTH + req.n_windows * PREDICTION_LENGTH + 24)
        candles = await market_service.get_klines(clean, interval="1h", limit=candle_limit)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Market history unavailable: {exc}") from exc

    closes = [c["close"] for c in candles]
    timestamps = [c["timestamp"] for c in candles]
    regime = detect_market_regime_pelt(closes[-200:], timestamps[-200:]).to_dict()

    def _run_compare_sync() -> tuple[dict[str, Any], dict[str, Any] | None, dict[str, Any], dict[str, Any] | None]:
        c2 = chronos_manager.forecast(clean, "chronos-2", candles, regime)
        e2 = (
            evaluation_service.evaluate_model(clean, "chronos-2", candles, n_windows=req.n_windows)
            if req.include_backtest
            else None
        )
        c3 = chronos_manager.forecast(clean, "chronos-3", candles, regime)
        e3 = (
            evaluation_service.evaluate_model(clean, "chronos-3", candles, n_windows=req.n_windows)
            if req.include_backtest
            else None
        )
        return c2, e2, c3, e3

    try:
        f_c2, eval_c2, f_c3, eval_c3 = await asyncio.wait_for(
            asyncio.to_thread(_run_compare_sync),
            timeout=INFERENCE_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(status_code=504, detail="Dual-model comparison timed out") from exc

    med2 = np.asarray(f_c2["prediction"], dtype=np.float64)
    med3 = np.asarray(f_c3["prediction"], dtype=np.float64)
    abs_diffs = np.abs(med2 - med3)
    pct_diffs = (abs_diffs / np.maximum(med2, 1e-9)) * 100.0
    end_delta = float(med3[-1] - med2[-1])
    end_delta_pct = float((end_delta / max(float(med2[-1]), 1e-9)) * 100.0)

    hist = candles[-72:]
    return {
        "symbol": clean,
        "ticker": clean.replace("USDT", ""),
        "currentPrice": round(float(candles[-1]["close"]), 6),
        "regime": regime,
        "history": [
            {
                "timestamp": c["timestamp"],
                "open": c["open"],
                "high": c["high"],
                "low": c["low"],
                "close": c["close"],
                "volume": c["volume"],
            }
            for c in hist
        ],
        "chronos2": {**f_c2, "evaluation": eval_c2},
        "chronos3": {**f_c3, "evaluation": eval_c3},
        "comparison": {
            "agreement": f_c2["direction"] == f_c3["direction"],
            "meanAbsoluteDifference": round(float(np.mean(abs_diffs)), 4),
            "meanPctDifference": round(float(np.mean(pct_diffs)), 3),
            "endTargetDelta": round(end_delta, 4),
            "endTargetDeltaPct": round(end_delta_pct, 3),
            "latencyDeltaMs": round(
                f_c2["metrics"]["latencyMs"] - f_c3["metrics"]["latencyMs"],
                2,
            ),
        },
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/v1/evaluate", dependencies=[Depends(require_backend_secret)])
async def evaluate_models(req: EvaluateRequest) -> dict[str, Any]:
    clean = normalize_symbol(req.symbol)
    limit = CONTEXT_LENGTH + req.n_windows * PREDICTION_LENGTH + 24
    candles = await market_service.get_klines(clean, interval="1h", limit=limit)
    c2_eval = await asyncio.wait_for(
        asyncio.to_thread(evaluation_service.evaluate_model, clean, "chronos-2", candles, req.n_windows),
        timeout=INFERENCE_TIMEOUT_SECONDS,
    )
    c3_eval = await asyncio.wait_for(
        asyncio.to_thread(evaluation_service.evaluate_model, clean, "chronos-3", candles, req.n_windows),
        timeout=INFERENCE_TIMEOUT_SECONDS,
    )
    return {
        "symbol": clean,
        "chronos2": c2_eval,
        "chronos3": c3_eval,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/predict", dependencies=[Depends(require_backend_secret)])
async def legacy_predict_compat(req: LegacyPredictRequest) -> dict[str, Any]:
    """
    Backward-compatible adapter preserving the original /predict endpoint contract
    while powered by Chronos-2 / Chronos-3 instead of TFT.
    """
    return await _run_forecast_with_fallback(req.symbol, req.model)
