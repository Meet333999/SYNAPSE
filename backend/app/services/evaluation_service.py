from __future__ import annotations

import math
import time
from typing import Any

import numpy as np

from ..core.config import BACKTEST_CACHE_TTL_SECONDS, CONTEXT_LENGTH, PREDICTION_LENGTH
from .chronos_service import ChronosModelManager, ModelKey


class HistoricalEvaluationService:
    """
    Performs rolling-origin backtesting over identical historical Binance
    OHLCV windows for Chronos-2 and Chronos-3 with zero future-data leakage.
    """

    def __init__(self, model_manager: ChronosModelManager) -> None:
        self._manager = model_manager
        self._cache: dict[tuple[str, ModelKey, int, int], tuple[float, dict[str, Any]]] = {}

    @staticmethod
    def _pinball_loss(y_true: np.ndarray, y_pred: np.ndarray, q: float) -> float:
        err = y_true - y_pred
        return float(np.mean(np.maximum(q * err, (q - 1.0) * err)))

    def evaluate_model(
        self,
        symbol: str,
        model_key: ModelKey,
        candles: list[dict[str, Any]],
        n_windows: int = 3,
    ) -> dict[str, Any]:
        """
        Evaluate `model_key` over `n_windows` non-overlapping 24h rolling-origin
        windows using 168h strict historical lookback before each origin.
        """
        clean_sym = symbol.upper()
        last_ms = int(candles[-1]["openTimeMs"])
        cache_key = (clean_sym, model_key, last_ms, n_windows)
        now = time.time()

        cached = self._cache.get(cache_key)
        if cached and cached[0] > now:
            return {**cached[1], "cached": True}

        required = CONTEXT_LENGTH + n_windows * PREDICTION_LENGTH
        if len(candles) < CONTEXT_LENGTH + PREDICTION_LENGTH:
            raise ValueError(
                f"Insufficient historical candles for backtesting: need >= {CONTEXT_LENGTH + PREDICTION_LENGTH}, got {len(candles)}."
            )

        effective_windows = min(
            n_windows,
            max(1, (len(candles) - CONTEXT_LENGTH) // PREDICTION_LENGTH),
        )

        all_actual: list[float] = []
        all_low: list[float] = []
        all_median: list[float] = []
        all_high: list[float] = []
        direction_hits = 0
        window_summaries: list[dict[str, Any]] = []
        latencies: list[float] = []

        total_len = len(candles)
        for w in range(effective_windows, 0, -1):
            origin_idx = total_len - w * PREDICTION_LENGTH
            # Strict historical context ending at origin_idx (exclusive)
            context_slice = candles[max(0, origin_idx - CONTEXT_LENGTH):origin_idx]
            target_slice = candles[origin_idx:origin_idx + PREDICTION_LENGTH]
            if len(context_slice) < CONTEXT_LENGTH or len(target_slice) < PREDICTION_LENGTH:
                continue

            raw = self._manager.forecast_raw(
                model_key=model_key,
                candles=context_slice,
                prediction_length=PREDICTION_LENGTH,
            )
            latencies.append(raw["latencyMs"])

            actual_prices = [float(c["close"]) for c in target_slice]
            anchor_price = float(context_slice[-1]["close"])

            pred_dir = raw["median"][-1] - anchor_price
            actual_dir = actual_prices[-1] - anchor_price
            hit = (pred_dir >= 0 and actual_dir >= 0) or (pred_dir < 0 and actual_dir < 0)
            if hit:
                direction_hits += 1

            w_mae = float(np.mean(np.abs(np.array(actual_prices) - np.array(raw["median"]))))
            window_summaries.append({
                "originTimestamp": context_slice[-1]["timestamp"],
                "endTimestamp": target_slice[-1]["timestamp"],
                "anchorPrice": round(anchor_price, 4),
                "actualEndPrice": round(actual_prices[-1], 4),
                "predictedEndPrice": round(raw["median"][-1], 4),
                "windowMae": round(w_mae, 4),
                "directionHit": hit,
            })

            all_actual.extend(actual_prices)
            all_low.extend(raw["low"])
            all_median.extend(raw["median"])
            all_high.extend(raw["high"])

        if not all_actual:
            raise RuntimeError("No valid rolling-origin evaluation windows could be constructed.")

        y_true = np.asarray(all_actual, dtype=np.float64)
        y_lo = np.asarray(all_low, dtype=np.float64)
        y_med = np.asarray(all_median, dtype=np.float64)
        y_hi = np.asarray(all_high, dtype=np.float64)

        mae = float(np.mean(np.abs(y_true - y_med)))
        rmse = float(math.sqrt(np.mean((y_true - y_med) ** 2)))

        non_zero_mask = np.abs(y_true) > 1e-9
        mape = (
            float(np.mean(np.abs((y_true[non_zero_mask] - y_med[non_zero_mask]) / y_true[non_zero_mask])) * 100.0)
            if np.any(non_zero_mask)
            else 0.0
        )

        ql_10 = self._pinball_loss(y_true, y_lo, 0.1)
        ql_50 = self._pinball_loss(y_true, y_med, 0.5)
        ql_90 = self._pinball_loss(y_true, y_hi, 0.9)
        mean_quantile_loss = (ql_10 + ql_50 + ql_90) / 3.0

        denom = float(np.sum(np.abs(y_true)))
        wql = (2.0 * (ql_10 + ql_50 + ql_90) * len(y_true) / (3.0 * denom)) if denom > 1e-9 else 0.0

        # Coverage: fraction of actual points falling inside [q10, q90]
        coverage_pct = float(np.mean((y_true >= y_lo) & (y_true <= y_hi)) * 100.0)
        directional_accuracy_pct = (direction_hits / max(len(window_summaries), 1)) * 100.0

        report = {
            "symbol": clean_sym,
            "modelKey": model_key,
            "windowsEvaluated": len(window_summaries),
            "contextHours": CONTEXT_LENGTH,
            "horizonHours": PREDICTION_LENGTH,
            "totalPointsEvaluated": len(all_actual),
            "mae": round(mae, 4),
            "rmse": round(rmse, 4),
            "mapePct": round(mape, 3),
            "quantileLoss": round(mean_quantile_loss, 4),
            "weightedQuantileLoss": round(wql, 5),
            "directionalAccuracyPct": round(directional_accuracy_pct, 1),
            "intervalCoveragePct": round(coverage_pct, 1),
            "avgLatencyMs": round(float(np.mean(latencies)), 2) if latencies else 0.0,
            "windows": window_summaries,
            "cached": False,
        }

        self._cache[cache_key] = (now + BACKTEST_CACHE_TTL_SECONDS, report)
        return report
