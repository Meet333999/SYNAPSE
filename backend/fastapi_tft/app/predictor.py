from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from pytorch_forecasting import TimeSeriesDataSet
from pytorch_forecasting.data import GroupNormalizer

DEFAULT_CHECKPOINT = "/models/tft_final_full_state.ckpt"
MAX_ENCODER_LENGTH = 48
MAX_PREDICTION_LENGTH = 24


@dataclass
class QuantileForecast:
    median: list[float]
    low: list[float]
    high: list[float]


def _to_float_list(array: np.ndarray) -> list[float]:
    return [float(x) for x in array.astype(np.float64).tolist()]


def _extract_quantiles(raw: torch.Tensor | tuple | list) -> QuantileForecast:
    values = raw[0] if isinstance(raw, (tuple, list)) else raw
    if not isinstance(values, torch.Tensor):
        raise RuntimeError("Unexpected prediction output type from model.")

    arr = values.detach().cpu().numpy()
    if arr.ndim == 2:
        median = arr[0]
        return QuantileForecast(median=_to_float_list(median), low=_to_float_list(median), high=_to_float_list(median))

    if arr.ndim == 3:
        sample = arr[0]
        q_count = sample.shape[-1]
        if q_count < 3:
            base = sample[:, min(0, q_count - 1)]
            return QuantileForecast(median=_to_float_list(base), low=_to_float_list(base), high=_to_float_list(base))
        low = sample[:, 0]
        median = sample[:, 1]
        high = sample[:, 2]
        return QuantileForecast(median=_to_float_list(median), low=_to_float_list(low), high=_to_float_list(high))

    raise RuntimeError(f"Unsupported prediction shape: {arr.shape}")


class TftInferenceService:
    def __init__(self) -> None:
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = None
        self._load_model_once()

    def _load_model_once(self) -> None:
        if self.model is not None:
            return
        checkpoint_path = self._resolve_checkpoint_path()
        if not checkpoint_path.exists():
            raise FileNotFoundError(f"TFT checkpoint not found at: {checkpoint_path}")
        self.model = torch.load(str(checkpoint_path), map_location=self.device)
        if hasattr(self.model, "to"):
            self.model.to(self.device)
        if hasattr(self.model, "eval"):
            self.model.eval()

    @staticmethod
    def _resolve_checkpoint_path() -> Path:
        env_path = os.getenv("TFT_CHECKPOINT_PATH")
        if env_path:
            return Path(env_path).expanduser().resolve()

        # Preferred production path from architecture requirements.
        prod_path = Path(DEFAULT_CHECKPOINT)
        if prod_path.exists():
            return prod_path.resolve()

        # Local development fallback in this repository.
        repo_root = Path(__file__).resolve().parents[3]
        local_path = repo_root / "models" / "tft_final_full_state.ckpt"
        if local_path.exists():
            return local_path.resolve()

        return prod_path

    @staticmethod
    def _to_dataframe(symbol: str, data: list[dict]) -> pd.DataFrame:
        df = pd.DataFrame(data).copy()
        df["symbol"] = symbol
        dtype_map = {
            "time_idx": "int64",
            "open": "float64",
            "high": "float64",
            "low": "float64",
            "close": "float64",
            "volume": "float64",
            "market_volume": "float64",
            "market_regime": "string",
            "symbol": "string",
        }
        for col, dtype in dtype_map.items():
            df[col] = df[col].astype(dtype)
        return df

    @staticmethod
    def _make_dataset(df: pd.DataFrame) -> TimeSeriesDataSet:
        # Must mirror training config exactly.
        return TimeSeriesDataSet(
            df,
            time_idx="time_idx",
            target="close",
            group_ids=["symbol"],
            max_encoder_length=MAX_ENCODER_LENGTH,
            max_prediction_length=MAX_PREDICTION_LENGTH,
            static_categoricals=["symbol"],
            time_varying_known_reals=["time_idx"],
            time_varying_known_categoricals=["market_regime"],
            time_varying_unknown_reals=[
                "open",
                "high",
                "low",
                "volume",
                "market_volume",
                "close",
            ],
            target_normalizer=GroupNormalizer(groups=["symbol"], transformation="log"),
            add_relative_time_idx=False,
            add_target_scales=False,
            add_encoder_length=False,
        )

    @staticmethod
    def _trend_from_forecast(last_actual: float, last_predicted: float) -> str:
        if last_actual <= 0:
            return "neutral"
        delta = (last_predicted - last_actual) / last_actual
        if delta > 0.002:
            return "bullish"
        if delta < -0.002:
            return "bearish"
        return "neutral"

    @staticmethod
    def _confidence(low: list[float], high: list[float], median: list[float]) -> float:
        if not median:
            return 0.0
        m = np.array(median)
        l = np.array(low) if low else m
        h = np.array(high) if high else m
        spread = np.abs(h - l)
        scale = np.maximum(np.abs(m), 1e-6)
        rel_spread = float(np.mean(spread / scale))
        return max(0.0, min(1.0, 1.0 - rel_spread))

    def predict(self, symbol: str, data: list[dict]) -> dict:
        if len(data) < MAX_ENCODER_LENGTH:
            raise ValueError("Input data must contain at least 48 rows.")

        df = self._to_dataframe(symbol=symbol, data=data)
        dataset = self._make_dataset(df)
        dataloader = dataset.to_dataloader(train=False, batch_size=1, num_workers=0)

        with torch.no_grad():
            raw = self.model.predict(dataloader, mode="quantiles")
        quantiles = _extract_quantiles(raw)

        last_actual = float(df["close"].iloc[-1])
        last_pred = quantiles.median[-1] if quantiles.median else last_actual
        trend = self._trend_from_forecast(last_actual=last_actual, last_predicted=last_pred)
        confidence = self._confidence(quantiles.low, quantiles.high, quantiles.median)

        return {
            "prediction": quantiles.median,
            "trend": trend,
            "confidence": confidence,
            "quantiles": {"low": quantiles.low, "high": quantiles.high},
        }
