from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import numpy as np
import ruptures as rpt


RegimeLabel = Literal["bull", "bear", "neutral"]


@dataclass
class PeltRegimeResult:
    regime: RegimeLabel
    changepoints: list[int]
    changepoint_timestamps: list[str]
    last_changepoint_at: str | None
    regime_duration_hours: int
    segment_return_pct: float
    volatility_24h_pct: float
    summary: str

    def to_dict(self) -> dict:
        return {
            "regime": self.regime,
            "changepoints": self.changepoints,
            "changepoint_timestamps": self.changepoint_timestamps,
            "last_changepoint_at": self.last_changepoint_at,
            "regime_duration_hours": self.regime_duration_hours,
            "segment_return_pct": round(self.segment_return_pct, 3),
            "volatility_24h_pct": round(self.volatility_24h_pct, 3),
            "summary": self.summary,
        }


def detect_market_regime_pelt(
    closes: list[float],
    timestamps: list[str] | None = None,
    penalty: float = 3.0,
    min_size: int = 12,
) -> PeltRegimeResult:
    """
    Detect structural market regime changepoints using Pruned Exact Linear Time (PELT)
    over standardized hourly log returns and realized volatility.
    """
    arr = np.asarray(closes, dtype=np.float64)
    if arr.size < 24:
        return PeltRegimeResult(
            regime="neutral",
            changepoints=[],
            changepoint_timestamps=[],
            last_changepoint_at=None,
            regime_duration_hours=int(arr.size),
            segment_return_pct=0.0,
            volatility_24h_pct=0.0,
            summary="Insufficient history for PELT changepoint segmentation; regime treated as neutral.",
        )

    safe_arr = np.maximum(arr, 1e-9)
    log_returns = np.diff(np.log(safe_arr))
    std = float(np.std(log_returns)) or 1e-6
    signal = ((log_returns - float(np.mean(log_returns))) / std).reshape(-1, 1)

    changepoints: list[int] = []
    if signal.shape[0] >= max(min_size * 2, 24):
        try:
            algo = rpt.Pelt(model="rbf", min_size=min_size, jump=1).fit(signal)
            # ruptures returns end-of-segment indices including len(signal)
            raw_bkps = algo.predict(pen=penalty)
            changepoints = [int(idx) for idx in raw_bkps[:-1] if 0 < idx < len(arr) - 1]
        except Exception:
            changepoints = []

    last_cp = changepoints[-1] if changepoints else 0
    segment = safe_arr[last_cp:]
    if segment.size < 2:
        segment = safe_arr[-min(24, safe_arr.size):]

    seg_return_pct = float(((segment[-1] - segment[0]) / segment[0]) * 100.0)
    recent_returns = log_returns[-24:] if log_returns.size >= 24 else log_returns
    vol_24h_pct = float(np.std(recent_returns) * np.sqrt(24.0) * 100.0) if recent_returns.size else 0.0

    # Classify current segment regime combining cumulative drift and slope
    x = np.arange(segment.size, dtype=np.float64)
    slope = float(np.polyfit(x, np.log(segment), 1)[0]) if segment.size >= 3 else 0.0
    annualized_hourly_drift = slope * 24.0 * 100.0

    if seg_return_pct > 1.25 or annualized_hourly_drift > 0.65:
        regime: RegimeLabel = "bull"
    elif seg_return_pct < -1.25 or annualized_hourly_drift < -0.65:
        regime = "bear"
    else:
        regime = "neutral"

    cp_timestamps: list[str] = []
    if timestamps and len(timestamps) == len(closes):
        cp_timestamps = [timestamps[idx] for idx in changepoints if idx < len(timestamps)]
    last_cp_at = cp_timestamps[-1] if cp_timestamps else (timestamps[0] if timestamps else None)

    duration = int(len(closes) - last_cp)
    summary = (
        f"PELT detected {len(changepoints)} structural changepoint(s) over {len(closes)}h. "
        f"Current {regime.upper()} regime has persisted for {duration}h "
        f"({seg_return_pct:+.2f}% segment return, {vol_24h_pct:.2f}% 24h realized volatility)."
    )

    return PeltRegimeResult(
        regime=regime,
        changepoints=changepoints,
        changepoint_timestamps=cp_timestamps,
        last_changepoint_at=last_cp_at,
        regime_duration_hours=duration,
        segment_return_pct=seg_return_pct,
        volatility_24h_pct=vol_24h_pct,
        summary=summary,
    )
