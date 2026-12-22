from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

# Safely resolve repo root whether deployed from monorepo root or rootDirectory=backend
_BASE_DIR = Path(__file__).resolve().parents[2]
REPO_ROOT = _BASE_DIR.parent if _BASE_DIR.name == "backend" else _BASE_DIR
ENV_LOCAL = REPO_ROOT / ".env.local"
if ENV_LOCAL.exists():
    load_dotenv(ENV_LOCAL, override=False)

CHRONOS2_MODEL_ID = os.getenv("CHRONOS2_MODEL_ID", "amazon/chronos-2")
CHRONOS3_MODEL_ID = os.getenv("CHRONOS3_MODEL_ID", "amazon/chronos-3-tiny")

_default_cache_dir = (
    "/tmp/chronos_cache"
    if os.getenv("VERCEL")
    else str(REPO_ROOT / "models" / "chronos_cache")
)
_raw_cache_dir = os.getenv("CHRONOS_CACHE_DIR", _default_cache_dir)
CHRONOS_CACHE_DIR = str(Path(_raw_cache_dir).expanduser().resolve())

CHRONOS_DEVICE = os.getenv("CHRONOS_DEVICE", "auto").lower()
CHRONOS_MAX_LOADED_MODELS = int(os.getenv("CHRONOS_MAX_LOADED_MODELS", "1"))
FORECAST_CACHE_TTL_SECONDS = int(os.getenv("FORECAST_CACHE_TTL_SECONDS", "900"))
BACKTEST_CACHE_TTL_SECONDS = int(os.getenv("BACKTEST_CACHE_TTL_SECONDS", "1800"))
INFERENCE_TIMEOUT_SECONDS = float(os.getenv("INFERENCE_TIMEOUT_SECONDS", "50"))
BACKEND_API_SECRET = os.getenv("BACKEND_API_SECRET", "").strip()

CONTEXT_LENGTH = 168  # 168 hourly observations (7 days)
PREDICTION_LENGTH = 24  # 24 hourly predictions (24 hours)
QUANTILE_LEVELS = [0.1, 0.5, 0.9]

INITIAL_SYMBOLS = [
    "BTCUSDT",
    "ETHUSDT",
    "BNBUSDT",
    "SOLUSDT",
    "XRPUSDT",
    "DOGEUSDT",
    "ADAUSDT",
    "AVAXUSDT",
]

EXTRA_SYMBOLS = [
    "DOTUSDT",
    "MATICUSDT",
    "LINKUSDT",
    "LTCUSDT",
    "UNIUSDT",
    "AAVEUSDT",
    "ATOMUSDT",
]

ALL_TRACKED_SYMBOLS = INITIAL_SYMBOLS + EXTRA_SYMBOLS

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]
