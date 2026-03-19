from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, model_validator


MarketRegime = Literal["bull", "bear", "sideways"]


class TftDataPoint(BaseModel):
    time_idx: int
    open: float
    high: float
    low: float
    close: float
    volume: float
    market_volume: float
    market_regime: MarketRegime


class PredictRequest(BaseModel):
    symbol: str = Field(min_length=3)
    data: list[TftDataPoint]

    @model_validator(mode="after")
    def validate_min_length(self) -> "PredictRequest":
        if len(self.data) < 48:
            raise ValueError("Input data must contain at least 48 rows.")
        return self


class Quantiles(BaseModel):
    low: list[float]
    high: list[float]


class PredictResponse(BaseModel):
    prediction: list[float]
    trend: Literal["bullish", "bearish", "neutral"]
    confidence: float = Field(ge=0, le=1)
    quantiles: Quantiles
    timestamp: str

    @staticmethod
    def now_timestamp() -> str:
        return datetime.now(timezone.utc).isoformat()
