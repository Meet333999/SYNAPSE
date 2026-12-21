from __future__ import annotations

import gc
import json
import logging
import os
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal

import numpy as np
import psutil
import torch

from ..core.config import (
    CHRONOS2_MODEL_ID,
    CHRONOS3_MODEL_ID,
    CHRONOS_CACHE_DIR,
    CHRONOS_DEVICE,
    CHRONOS_MAX_LOADED_MODELS,
    CONTEXT_LENGTH,
    FORECAST_CACHE_TTL_SECONDS,
    PREDICTION_LENGTH,
    QUANTILE_LEVELS,
)

# Configure HuggingFace cache directory before importing chronos/transformers
Path(CHRONOS_CACHE_DIR).mkdir(parents=True, exist_ok=True)
os.environ.setdefault("HF_HOME", CHRONOS_CACHE_DIR)
os.environ.setdefault("HUGGINGFACE_HUB_CACHE", CHRONOS_CACHE_DIR)

from chronos import BaseChronosPipeline  # noqa: E402

logger = logging.getLogger(__name__)

ModelKey = Literal["chronos-2", "chronos-3"]


@dataclass(frozen=True)
class ModelSpec:
    key: ModelKey
    model_id: str
    display_name: str
    generation: str
    parameters: str
    architecture: str
    attribution: str
    context_limit: int
    supports_covariates: bool


def get_model_specs() -> dict[ModelKey, ModelSpec]:
    c3_params = "~25M" if "tiny" in CHRONOS3_MODEL_ID else "~46M" if "mini" in CHRONOS3_MODEL_ID else "Pretrained"
    return {
        "chronos-2": ModelSpec(
            key="chronos-2",
            model_id=CHRONOS2_MODEL_ID,
            display_name="Chronos-2",
            generation="2nd Generation",
            parameters="~120M",
            architecture="Encoder-only Time-Series Transformer",
            attribution=f"Pretrained by Amazon ({CHRONOS2_MODEL_ID})",
            context_limit=8192,
            supports_covariates=True,
        ),
        "chronos-3": ModelSpec(
            key="chronos-3",
            model_id=CHRONOS3_MODEL_ID,
            display_name="Chronos-3",
            generation="3rd Generation",
            parameters=c3_params,
            architecture="Pretrained Time-Series Foundation Model",
            attribution=f"Pretrained by Amazon ({CHRONOS3_MODEL_ID})",
            context_limit=32768,
            supports_covariates=True,
        ),
    }


def _resolve_device() -> str:
    if CHRONOS_DEVICE == "cpu":
        return "cpu"
    if CHRONOS_DEVICE == "cuda":
        return "cuda" if torch.cuda.is_available() else "cpu"
    return "cuda" if torch.cuda.is_available() else "cpu"


def _memory_snapshot(device: str) -> tuple[float, float]:
    rss_mb = psutil.Process(os.getpid()).memory_info().rss / (1024.0 * 1024.0)
    gpu_mb = 0.0
    if device == "cuda" and torch.cuda.is_available():
        gpu_mb = torch.cuda.memory_allocated() / (1024.0 * 1024.0)
    return round(rss_mb, 2), round(gpu_mb, 2)


class ChronosModelManager:
    """
    Manages lazy loading, local weight caching, memory-bounded eviction,
    and quantile forecasting for both Amazon Chronos-2 and Chronos-3 models.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._pipelines: dict[ModelKey, Any] = {}
        self._load_times_ms: dict[ModelKey, float] = {}
        self._device = _resolve_device()
        self._forecast_cache: dict[tuple[str, ModelKey, int], tuple[float, dict[str, Any]]] = {}
        self._last_valid: dict[tuple[str, ModelKey], dict[str, Any]] = {}
        self._stale_file = Path(CHRONOS_CACHE_DIR) / "last_valid_forecasts.json"
        self._load_stale_disk()

    def _load_stale_disk(self) -> None:
        try:
            if self._stale_file.exists():
                raw = json.loads(self._stale_file.read_text(encoding="utf-8"))
                for k, v in raw.items():
                    sym, mkey = k.split("::", 1)
                    self._last_valid[(sym, mkey)] = v  # type: ignore[index]
        except Exception as exc:
            logger.debug("Could not load stale forecast cache: %s", exc)

    def _save_stale_disk(self) -> None:
        try:
            serializable = {f"{sym}::{mkey}": val for (sym, mkey), val in self._last_valid.items()}
            self._stale_file.write_text(json.dumps(serializable), encoding="utf-8")
        except Exception as exc:
            logger.debug("Could not persist stale forecast cache: %s", exc)

    @property
    def device(self) -> str:
        return self._device

    def get_loaded_models(self) -> list[str]:
        return list(self._pipelines.keys())

    def _evict_other_models_if_needed(self, target_key: ModelKey) -> None:
        if CHRONOS_MAX_LOADED_MODELS <= 0:
            return
        while len(self._pipelines) >= CHRONOS_MAX_LOADED_MODELS:
            evict_key = next((k for k in self._pipelines if k != target_key), None)
            if evict_key is None:
                break
            logger.info("Unloading idle model %s to respect memory limit", evict_key)
            del self._pipelines[evict_key]
            gc.collect()
            if torch.cuda.is_available():
                torch.cuda.empty_cache()

    def _get_or_load_pipeline(self, model_key: ModelKey) -> Any:
        if model_key in self._pipelines:
            return self._pipelines[model_key]

        specs = get_model_specs()
        spec = specs[model_key]
        self._evict_other_models_if_needed(model_key)

        t0 = time.perf_counter()
        dtype = torch.float16 if self._device == "cuda" else torch.float32
        try:
            logger.info("Loading %s (%s) on device=%s...", spec.display_name, spec.model_id, self._device)
            pipeline = BaseChronosPipeline.from_pretrained(
                spec.model_id,
                device_map=self._device,
                dtype=dtype,
            )
        except MemoryError as exc:
            gc.collect()
            raise RuntimeError(f"Insufficient memory to load {spec.model_id}: {exc}") from exc
        except TypeError:
            # Fallback if dtype kwarg differs across versions
            pipeline = BaseChronosPipeline.from_pretrained(
                spec.model_id,
                device_map=self._device,
            )

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        self._pipelines[model_key] = pipeline
        self._load_times_ms[model_key] = round(elapsed_ms, 2)
        logger.info("Loaded %s in %.1f ms", spec.model_id, elapsed_ms)
        return pipeline

    @staticmethod
    def _build_task_inputs(candles: list[dict[str, Any]]) -> list[dict[str, Any]]:
        window = candles[-CONTEXT_LENGTH:]
        closes = np.asarray([float(c["close"]) for c in window], dtype=np.float32)
        opens = np.asarray([float(c["open"]) for c in window], dtype=np.float32)
        highs = np.asarray([float(c["high"]) for c in window], dtype=np.float32)
        lows = np.asarray([float(c["low"]) for c in window], dtype=np.float32)
        volumes = np.asarray([float(c["volume"]) for c in window], dtype=np.float32)

        return [
            {
                "target": closes,
                "past_covariates": {
                    "open": opens,
                    "high": highs,
                    "low": lows,
                    "volume": volumes,
                },
            }
        ]

    @staticmethod
    def _extract_quantile_arrays(
        quantiles_out: list[torch.Tensor] | torch.Tensor,
        prediction_length: int,
    ) -> tuple[list[float], list[float], list[float]]:
        """
        Parse Chronos predict_quantiles output.
        quantiles_out is list[Tensor] where each item has shape [num_variates, prediction_length, num_quantiles]
        or [prediction_length, num_quantiles] depending on model/inputs.
        """
        q_tensor = quantiles_out[0] if isinstance(quantiles_out, (list, tuple)) else quantiles_out
        arr = q_tensor.detach().cpu().float().numpy()

        if arr.ndim == 3:
            # [variates, prediction_length, num_quantiles] -> target is variate 0
            arr = arr[0]
        elif arr.ndim == 4:
            arr = arr[0, 0]

        if arr.ndim != 2 or arr.shape[0] < prediction_length or arr.shape[1] < 3:
            raise RuntimeError(f"Unexpected Chronos quantile output shape: {arr.shape}")

        arr = arr[:prediction_length, :]
        low = [max(0.0, float(x)) for x in arr[:, 0]]
        median = [max(0.0, float(x)) for x in arr[:, 1]]
        high = [max(0.0, float(x)) for x in arr[:, 2]]

        # Enforce monotonicity low <= median <= high cleanly
        for i in range(prediction_length):
            lo, med, hi = low[i], median[i], high[i]
            low[i] = min(lo, med, hi)
            high[i] = max(lo, med, hi)
            median[i] = min(max(med, low[i]), high[i])

        return low, median, high

    def forecast_raw(
        self,
        model_key: ModelKey,
        candles: list[dict[str, Any]],
        prediction_length: int = PREDICTION_LENGTH,
    ) -> dict[str, Any]:
        """Run raw Chronos-2 or Chronos-3 inference on a list of OHLCV candle dicts."""
        if len(candles) < 48:
            raise ValueError(f"At least 48 hourly candles required, received {len(candles)}.")

        task_inputs = self._build_task_inputs(candles)

        with self._lock:
            pipeline = self._get_or_load_pipeline(model_key)
            t0 = time.perf_counter()
            try:
                quantiles_out, _ = pipeline.predict_quantiles(
                    inputs=task_inputs,
                    prediction_length=prediction_length,
                    quantile_levels=QUANTILE_LEVELS,
                )
            except Exception as exc:
                # Univariate fallback if a checkpoint variant rejects covariates
                logger.warning("%s covariate call fell back to univariate close: %s", model_key, exc)
                closes_only = [np.asarray([float(c["close"]) for c in candles[-CONTEXT_LENGTH:]], dtype=np.float32)]
                quantiles_out, _ = pipeline.predict_quantiles(
                    inputs=closes_only,
                    prediction_length=prediction_length,
                    quantile_levels=QUANTILE_LEVELS,
                )

            latency_ms = (time.perf_counter() - t0) * 1000.0
            rss_mb, gpu_mb = _memory_snapshot(self._device)

        low, median, high = self._extract_quantile_arrays(quantiles_out, prediction_length)
        if any(not np.isfinite(v) for v in low + median + high):
            raise RuntimeError(f"{model_key} produced non-finite values.")

        return {
            "low": low,
            "median": median,
            "high": high,
            "latencyMs": round(latency_ms, 2),
            "loadTimeMs": self._load_times_ms.get(model_key, 0.0),
            "memoryRssMb": rss_mb,
            "gpuMemoryMb": gpu_mb,
            "device": self._device,
        }

    def forecast(
        self,
        symbol: str,
        model_key: ModelKey,
        candles: list[dict[str, Any]],
        regime_info: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Generate or return a cached 24-hour probabilistic forecast for `symbol`
        using `model_key` ('chronos-2' or 'chronos-3').
        """
        clean_sym = symbol.upper()
        last_candle = candles[-1]
        last_ms = int(last_candle["openTimeMs"])
        cache_key = (clean_sym, model_key, last_ms)
        now = time.time()

        cached = self._forecast_cache.get(cache_key)
        if cached and cached[0] > now:
            hit = dict(cached[1])
            hit["metrics"] = {**hit["metrics"], "cached": True}
            return hit

        specs = get_model_specs()
        spec = specs[model_key]
        raw = self.forecast_raw(model_key=model_key, candles=candles, prediction_length=PREDICTION_LENGTH)

        last_dt = datetime.fromtimestamp(last_ms / 1000.0, tz=timezone.utc)
        timestamps = [
            (last_dt + timedelta(hours=step)).isoformat()
            for step in range(1, PREDICTION_LENGTH + 1)
        ]

        current_price = float(last_candle["close"])
        low = raw["low"]
        median = raw["median"]
        high = raw["high"]

        forecast_steps = []
        for idx in range(PREDICTION_LENGTH):
            med = median[idx]
            lo = low[idx]
            hi = high[idx]
            spread_pct = ((hi - lo) / max(med, 1e-9)) * 100.0
            forecast_steps.append({
                "step": idx + 1,
                "timestamp": timestamps[idx],
                "median": round(med, 6),
                "low": round(lo, 6),
                "high": round(hi, 6),
                "uncertaintyPct": round(spread_pct, 3),
            })

        target_price = median[-1]
        expected_change_pct = ((target_price - current_price) / max(current_price, 1e-9)) * 100.0
        if expected_change_pct > 0.25:
            direction = "BULLISH"
            trend = "bullish"
        elif expected_change_pct < -0.25:
            direction = "BEARISH"
            trend = "bearish"
        else:
            direction = "NEUTRAL"
            trend = "neutral"

        avg_spread_ratio = float(
            np.mean([(high[i] - low[i]) / max(median[i], 1e-9) for i in range(PREDICTION_LENGTH)])
        )
        confidence = round(max(0.55, min(0.96, 1.0 - avg_spread_ratio)), 4)

        result: dict[str, Any] = {
            "symbol": clean_sym,
            "ticker": clean_sym.replace("USDT", ""),
            "currentPrice": round(current_price, 6),
            "targetPrice": round(target_price, 6),
            "expectedChangePct": round(expected_change_pct, 3),
            "modelKey": spec.key,
            "modelMetadata": {
                "key": spec.key,
                "modelId": spec.model_id,
                "displayName": spec.display_name,
                "generation": spec.generation,
                "parameters": spec.parameters,
                "architecture": spec.architecture,
                "attribution": spec.attribution,
                "contextHours": min(len(candles), CONTEXT_LENGTH),
                "horizonHours": PREDICTION_LENGTH,
                "quantileLevels": QUANTILE_LEVELS,
            },
            "horizonHours": PREDICTION_LENGTH,
            "contextHours": min(len(candles), CONTEXT_LENGTH),
            "forecast": forecast_steps,
            # Legacy-compatible fields
            "prediction": [round(v, 6) for v in median],
            "quantiles": {
                "low": [round(v, 6) for v in low],
                "median": [round(v, 6) for v in median],
                "high": [round(v, 6) for v in high],
            },
            "timestamps": timestamps,
            "direction": direction,
            "trend": trend,
            "confidence": confidence,
            "uncertaintyAvgPct": round(avg_spread_ratio * 100.0, 3),
            "regime": regime_info,
            "metrics": {
                "latencyMs": raw["latencyMs"],
                "loadTimeMs": raw["loadTimeMs"],
                "memoryRssMb": raw["memoryRssMb"],
                "gpuMemoryMb": raw["gpuMemoryMb"],
                "device": raw["device"],
                "cached": False,
            },
            "stale": False,
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

        self._forecast_cache[cache_key] = (now + FORECAST_CACHE_TTL_SECONDS, result)
        self._last_valid[(clean_sym, model_key)] = result
        self._save_stale_disk()
        return result

    def get_last_valid_forecast(self, symbol: str, model_key: ModelKey) -> dict[str, Any] | None:
        item = self._last_valid.get((symbol.upper(), model_key))
        if not item:
            return None
        copy = dict(item)
        copy["stale"] = True
        return copy
