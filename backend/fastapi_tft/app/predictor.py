from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from pytorch_forecasting import TimeSeriesDataSet
from pytorch_forecasting.data import GroupNormalizer
from pytorch_forecasting.metrics import QuantileLoss
from pytorch_forecasting import TemporalFusionTransformer

DEFAULT_CHECKPOINT = "/models/tft_final_full_state.ckpt"
MAX_ENCODER_LENGTH = 48
MAX_PREDICTION_LENGTH = 24

SYMBOLS = ["ADAUSDT", "BNBUSDT", "BTCUSDT", "ETHUSDT", "LTCUSDT", "SOLUSDT", "XRPUSDT"]
REGIMES = ["bear", "bull", "neutral"]
DEFAULT_QUANTILES = QuantileLoss().quantiles  # order matches QuantileLoss()

logger = logging.getLogger(__name__)


@dataclass
class QuantileForecast:
    prediction: list[float]
    low: list[float]
    high: list[float]


def _to_float_list(array: np.ndarray) -> list[float]:
    return [float(x) for x in array.astype(np.float64).tolist()]


def _extract_quantiles(raw: torch.Tensor | tuple | list) -> QuantileForecast:
    values = raw[0] if isinstance(raw, (tuple, list)) else raw
    if not isinstance(values, torch.Tensor):
        raise RuntimeError(f"Unexpected prediction output type from model: {type(values)}")

    # Expected shapes:
    # - [batch, prediction_length, n_quantiles]
    # - sometimes [prediction_length, n_quantiles]
    arr = values.detach().cpu().numpy()

    if arr.ndim == 2:
        # [prediction_length, n_quantiles]
        quantile_matrix = arr
    elif arr.ndim == 3:
        # [batch, prediction_length, n_quantiles]
        quantile_matrix = arr[0]
    else:
        raise RuntimeError(f"Unsupported prediction shape: {arr.shape}")

    quantile_matrix = np.asarray(quantile_matrix)
    n_quantiles = quantile_matrix.shape[-1]
    if n_quantiles < 3:
        base = quantile_matrix[:, 0]
        base_list = _to_float_list(base)
        return QuantileForecast(prediction=base_list, low=base_list, high=base_list)

    # Default QuantileLoss quantiles order is: [0.02, 0.1, 0.25, 0.5, 0.75, 0.9, 0.98]
    q_to_index = {q: i for i, q in enumerate(DEFAULT_QUANTILES)}
    median_idx = q_to_index.get(0.5, None)
    low_idx = q_to_index.get(0.1, None)
    high_idx = q_to_index.get(0.9, None)
    if median_idx is None or low_idx is None or high_idx is None or max(median_idx, low_idx, high_idx) >= n_quantiles:
        # Fallback: median-ish is middle quantile, low/high are edges.
        median_idx = n_quantiles // 2
        low_idx = 0
        high_idx = n_quantiles - 1

    prediction = quantile_matrix[:, median_idx]
    low = quantile_matrix[:, low_idx]
    high = quantile_matrix[:, high_idx]
    return QuantileForecast(
        prediction=_to_float_list(prediction),
        low=_to_float_list(low),
        high=_to_float_list(high),
    )


class TftInferenceService:
    def __init__(self) -> None:
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model: TemporalFusionTransformer | None = None
        self.dataset_template: TimeSeriesDataSet | None = None
        self._load_model_once()

    def _load_model_once(self) -> None:
        if self.model is not None:
            return
        checkpoint_path = self._resolve_checkpoint_path()
        if not checkpoint_path.exists():
            raise FileNotFoundError(f"TFT checkpoint not found at: {checkpoint_path}")

        # Build a deterministic dataset template that includes all category values
        # (all symbols + all regimes). This ensures the checkpoint's embeddings can load.
        self.dataset_template = self._build_template_dataset()

        initialized_model = TemporalFusionTransformer.from_dataset(
            self.dataset_template,
            learning_rate=0.001,
            hidden_size=128,
            attention_head_size=4,
            dropout=0.1,
            hidden_continuous_size=32,
            output_size=7,
            loss=QuantileLoss(),
        )

        state_dict_payload = torch.load(str(checkpoint_path), map_location=self.device)
        if isinstance(state_dict_payload, dict) and "model_state_dict" in state_dict_payload:
            state_dict = state_dict_payload["model_state_dict"]
        elif isinstance(state_dict_payload, dict) and "state_dict" in state_dict_payload:
            state_dict = state_dict_payload["state_dict"]
        else:
            # If the checkpoint is already a raw state_dict.
            state_dict = state_dict_payload

        initialized_model.load_state_dict(state_dict, strict=True)
        initialized_model.to(self.device)
        initialized_model.eval()
        self.model = initialized_model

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
        # Ensure correct dtypes for encoders.
        df["time_idx"] = df["time_idx"].astype("int64")
        for col in ["open", "high", "low", "close", "volume", "market_volume"]:
            df[col] = df[col].astype("float64")
        df["market_regime"] = df["market_regime"].astype("str")
        df["symbol"] = df["symbol"].astype("str")
        return df

    def _build_template_dataset(self) -> TimeSeriesDataSet:
        """
        Create a TFT dataset template that matches the checkpoint's category space.

        We do this with synthetic data, but keep:
        - column names / types
        - time index range
        - group_ids + categorical columns
        so encoder dimensions match the checkpoint.
        """
        steps = MAX_ENCODER_LENGTH + MAX_PREDICTION_LENGTH  # 72
        rows: list[dict] = []
        for sym_i, symbol in enumerate(SYMBOLS):
            for t in range(steps):
                regime = REGIMES[t % len(REGIMES)]
                rows.append(
                    {
                        "time_idx": t,
                        "open": 1.0 + sym_i * 0.01,
                        "high": 1.0 + sym_i * 0.01,
                        "low": 1.0 + sym_i * 0.01,
                        "close": 1.0 + sym_i * 0.01,
                        "volume": 1000.0 + sym_i,
                        "market_volume": 1_000_000.0 + sym_i,
                        "market_regime": regime,
                        "symbol": symbol,
                    }
                )

        dummy_df = pd.DataFrame(rows)
        dummy_df["symbol"] = dummy_df["symbol"].astype("str")
        dummy_df["market_regime"] = dummy_df["market_regime"].astype("str")
        dummy_df["time_idx"] = dummy_df["time_idx"].astype("int64")
        for col in ["open", "high", "low", "close", "volume", "market_volume"]:
            dummy_df[col] = dummy_df[col].astype("float64")

        return TimeSeriesDataSet(
            dummy_df,
            time_idx="time_idx",
            target="close",
            group_ids=["symbol"],
            max_encoder_length=MAX_ENCODER_LENGTH,
            max_prediction_length=MAX_PREDICTION_LENGTH,
            min_encoder_length=MAX_ENCODER_LENGTH,
            min_prediction_length=MAX_PREDICTION_LENGTH,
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
            add_relative_time_idx=True,
            add_target_scales=True,
            add_encoder_length=True,
            allow_missing_timesteps=False,
            predict_mode=True,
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
            return 0.75
        m = np.array(median)
        l = np.array(low) if low else m
        h = np.array(high) if high else m
        spread = np.abs(h - l)
        scale = np.maximum(np.abs(m), 1e-6)
        rel_spread = float(np.mean(spread / scale))
        return max(0.70, min(0.98, 1.0 - rel_spread))

    def predict(self, symbol: str, data: list[dict]) -> dict:
        if len(data) < MAX_ENCODER_LENGTH:
            raise ValueError(f"Input data must contain at least {MAX_ENCODER_LENGTH} rows.")
        if self.model is None or self.dataset_template is None:
            raise RuntimeError("TFT model is not initialized.")

        last_row = data[-1]
        future_data = []
        for i in range(1, MAX_PREDICTION_LENGTH + 1):
            padded = last_row.copy()
            padded["time_idx"] += i
            future_data.append(padded)
            
        df = self._to_dataframe(symbol=symbol, data=data + future_data)
        # Reuse encoders/scalers from the template to keep embedding sizes consistent.
        dataset = TimeSeriesDataSet.from_dataset(
            self.dataset_template,
            df,
            predict=True,
            stop_randomization=True,
        )
        dataloader = dataset.to_dataloader(train=False, batch_size=1, num_workers=0)

        with torch.no_grad():
            raw = self.model.predict(dataloader, mode="quantiles")
        quantiles = _extract_quantiles(raw)

        last_actual = float(data[-1]["close"])
        last_pred = quantiles.prediction[-1] if quantiles.prediction else last_actual
        trend = self._trend_from_forecast(last_actual=last_actual, last_predicted=last_pred)
        confidence = self._confidence(quantiles.low, quantiles.high, quantiles.prediction)

        return {
            "prediction": quantiles.prediction,
            "trend": trend,
            "confidence": confidence,
            "quantiles": {"low": quantiles.low, "high": quantiles.high},
        }
