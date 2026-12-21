# SYNAPSE 2.0 — Multimodal Crypto Forecasting & Market Intelligence

**SYNAPSE 2.0** is a full-stack cryptocurrency forecasting and market intelligence platform integrating pretrained time-series foundation models (**Amazon Chronos-2** and **Amazon Chronos-3**), **PELT** structural changepoint regime detection, live **Binance** WebSocket market telemetry, **Firebase** authentication & Firestore persistence, and centralized **Gemini** AI interpretation.

---
## 2 minute Demo Video
https://drive.google.com/file/d/1nqa69XSCPixKEGJ5ye1AZHdi6XSu_x6e/view?usp=sharing

## Core Architecture & Pipeline

```text
Binance Public APIs (REST OHLCV + WebSocket Tickers)
        │
        ├──▶ FastAPI Market Data Hub (/ws/market, /api/v1/market/*)
        │         └── Shared in-memory price & kline cache
        │
        └──▶ Forecasting Engine (168h Context → 24h Horizon, 1h Frequency)
                  ├── Amazon Chronos-2 (amazon/chronos-2, ~120M params)
                  ├── Amazon Chronos-3 (amazon/chronos-3-tiny, ~25M params)
                  ├── Rolling-Origin Backtester (MAE, RMSE, MAPE, wQL, Dir. Acc)
                  └── PELT Regime Detector (ruptures RBF changepoints)
                            │
                            ▼
                Centralized Gemini Service (GEMINI_API_KEY + GEMINI_MODEL)
                  ├── Explains numerical Chronos forecasts & uncertainty cones
                  └── Never modifies or fabricates numerical price targets
```

---

## Model Attribution

- **Chronos-2** (`amazon/chronos-2`) and **Chronos-3** (`amazon/chronos-3-tiny` / `amazon/chronos-3-mini`) are pretrained time-series foundation models developed by **Amazon** ([HuggingFace Chronos-2](https://huggingface.co/amazon/chronos-2), [HuggingFace Chronos-3](https://huggingface.co/amazon/chronos-3-tiny)).
- **SYNAPSE 2.0** contributes the Binance OHLCV ingestion pipeline, FastAPI dual-model adapter & memory management, PELT structural regime detection, rolling-origin historical evaluation, interactive Next.js visualization, and grounded Gemini interpretation layer.

---

## Measured CPU Benchmark (Local Validation)

Measured on CPU (`torch 2.16.0`, `chronos-forecasting 3.0.0`, `168h` context → `24h` horizon, 3 rolling-origin windows):

| Asset | Model | Load Time | Inference Latency | Process RSS | MAE | RMSE | MAPE | wQL |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| BTCUSDT | Chronos-2 (120M) | 1,710 ms | 115.9 ms | 895.7 MB | $929.25 | $1,127.81 | 2.02% | 0.01258 |
| BTCUSDT | Chronos-3 (Tiny) | 747 ms | 137.0 ms | 561.2 MB | $881.79 | $1,062.28 | 1.91% | 0.01092 |
| ETHUSDT | Chronos-2 (120M) | 1,356 ms | 98.1 ms | 1,017.6 MB | $40.71 | $48.56 | 2.66% | 0.01956 |
| ETHUSDT | Chronos-3 (Tiny) | 770 ms | 138.8 ms | 592.4 MB | $38.70 | $46.93 | 2.53% | 0.01506 |
| SOLUSDT | Chronos-2 (120M) | 1,473 ms | 116.3 ms | 1,049.1 MB | $1.47 | $1.81 | 2.49% | 0.01777 |
| SOLUSDT | Chronos-3 (Tiny) | 755 ms | 131.8 ms | 606.2 MB | $1.47 | $1.85 | 2.49% | 0.01565 |

---

## Features

- **Forecasting Studio (`/forecast`)**: Independent **Chronos-2** and **Chronos-3** selection, side-by-side **Compare Models** mode, unified historical + 24h quantile cone charts (`10%–90%`), PELT regime telemetry, rolling-origin walk-forward backtest metrics, and Gemini interpretation.
- **Dashboard (`/`)**: Live portfolio valuation, BTC/ETH spot KPIs, tracked spot breadth/volume, multi-timeframe klines chart, Chronos-2 + PELT summary, Firestore watchlist, Fear & Greed Index, and Price Alerts.
- **Market Explorer (`/markets` & `/markets/[symbol]`)**: Live Binance USDT spot pairs, search/filter/sort, coin profiles, and Gemini coin analysis.
- **Portfolio (`/portfolio`)**: Firestore-synced holdings CRUD, P&L, allocation donut chart, CSV/PDF export, Chronos per-asset forecasts, Gemini risk review, and Gemini Investment Planner.
- **Compare (`/compare`)**: 2–6 asset live comparison, 7-day normalized return curves, Chronos-2 target comparison, and Gemini analysis.
- **Independent News (`/news` & `/news/[slug]`)**: Offline demonstration research dataset across 7 categories with search, filters, reading time, and related articles (zero external API or AI key required).
- **AI Assistant (`/chat`)**: Centralized Gemini markdown analyst.
- **Auth & Security**: Firebase Auth (Email/Password, Google OAuth, Password Recovery `/auth/forgot-password`), Email OTP 2FA via Nodemailer, and Firestore user settings persistence.

---

## Local Development

### 1. Environment Setup
Copy `.env.example` to `.env.local` and populate `GEMINI_API_KEY`, Firebase web config, and Gmail SMTP credentials.

### 2. Python FastAPI Backend
```bash
uv venv backend/.venv --python 3.12
uv pip install --python backend/.venv/Scripts/python.exe -r backend/requirements.txt
backend/.venv/Scripts/uvicorn.exe backend.app.main:app --host 0.0.0.0 --port 8000
```

### 3. Next.js Frontend
```bash
npm install
npm run dev
```

### 4. Tests & Verification
```bash
# Backend Chronos-2, Chronos-3, PELT & Backtest suite
backend/.venv/Scripts/python.exe -m pytest backend/tests/test_forecasting.py -v

# Frontend production build & lint
npm run build
npm run lint
```
