from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


ModelChoice = Literal["chronos-2", "chronos-3"]


class ForecastRequest(BaseModel):
    symbol: str = Field(default="BTCUSDT", min_length=2)
    model: ModelChoice = "chronos-2"
    include_backtest: bool = False


class CompareModelsRequest(BaseModel):
    symbol: str = Field(default="BTCUSDT", min_length=2)
    include_backtest: bool = True
    n_windows: int = Field(default=3, ge=1, le=6)


class EvaluateRequest(BaseModel):
    symbol: str = Field(default="BTCUSDT", min_length=2)
    n_windows: int = Field(default=3, ge=1, le=6)


class LegacyTftDataPoint(BaseModel):
    time_idx: int
    open: float
    high: float
    low: float
    close: float
    volume: float
    market_volume: float = 0.0
    market_regime: str = "neutral"


class LegacyPredictRequest(BaseModel):
    symbol: str = Field(min_length=2)
    data: list[LegacyTftDataPoint] | None = None
    model: ModelChoice = "chronos-2"
