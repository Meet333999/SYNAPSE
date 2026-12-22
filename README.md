# SYNAPSE 2.0 — Multimodal Crypto Forecasting & Market Intelligence Platform

**SYNAPSE 2.0** is an AI-powered cryptocurrency forecasting, market analytics, and portfolio intelligence platform built with **Next.js 16**, **FastAPI**, pretrained **Amazon Chronos-2 & Chronos-3** time-series foundation models, **PELT** structural regime detection, live **Binance** market data, **Firebase** Auth & Firestore, and centralized **Google Gemini** AI interpretation.

- **Live Web App (Vercel Hobby)**: https://synapse-2-sigma.vercel.app
- **Live Inference Backend (Vercel Python FastAPI)**: https://synapse-backend-lilac.vercel.app
- **2-Minute Demo Video**: https://drive.google.com/file/d/1nqa69XSCPixKEGJ5ye1AZHdi6XSu_x6e/view?usp=sharing

---

## Table of Contents

1. [Forecasting Evolution: From TFT (1.0) to Chronos-2 & Chronos-3 (2.0)](#forecasting-evolution-from-tft-10-to-chronos-2--chronos-3-20)
2. [End-to-End Prediction & Intelligence Pipeline](#end-to-end-prediction--intelligence-pipeline)
3. [Measured CPU Benchmarks](#measured-cpu-benchmarks)
4. [Platform Features & Pages](#platform-features--pages)
5. [AI Architecture & User Experience Levels](#ai-architecture--user-experience-levels)
6. [Security & Privacy Architecture](#security--privacy-architecture)
7. [Technology Stack & Repository Structure](#technology-stack--repository-structure)
8. [API Endpoints Reference](#api-endpoints-reference)
9. [Local Development & Testing](#local-development--testing)
10. [Deployment Architecture (Free Tier)](#deployment-architecture-free-tier)
11. [Model Attribution & License](#model-attribution--license)

---

## Forecasting Evolution: From TFT (1.0) to Chronos-2 & Chronos-3 (2.0)

### 1. Previous Forecasting Engine: Temporal Fusion Transformer (SYNAPSE 1.0)

In **SYNAPSE 1.0**, numerical forecasting was handled by a custom supervised **Temporal Fusion Transformer (TFT)** service (`backend/fastapi_tft/app/predictor.py`):

- **Implementation**: Built on PyTorch Lightning and `pytorch-forecasting` (`TemporalFusionTransformer`, `TimeSeriesDataSet`, `GroupNormalizer`, `QuantileLoss`).
- **Model State & Training**: Loaded static locally trained checkpoint weights (`models/tft_final_full_state.ckpt`).
- **Context & Horizon**: Used a **48-hour** encoder window (`MAX_ENCODER_LENGTH = 48`) to output a **24-hour** prediction horizon (`MAX_PREDICTION_LENGTH = 24`) across 7 `QuantileLoss` quantiles (`[0.02, 0.1, 0.25, 0.5, 0.75, 0.9, 0.98]`).
- **Asset Coverage**: Hardcoded to **7 specific training pairs** (`ADAUSDT`, `BNBUSDT`, `BTCUSDT`, `ETHUSDT`, `LTCUSDT`, `SOLUSDT`, `XRPUSDT`).
- **Limitations in Production**:
  - Could not generalize zero-shot to new cryptocurrency pairs without dataset rebuilding and model retraining.
  - Tightly coupled to `TimeSeriesDataSet` preprocessing schemas and large static `.ckpt` files.
  - Lacked side-by-side multi-model comparison and automated rolling-origin walk-forward evaluation.

### 2. What Replaced TFT in SYNAPSE 2.0

In **SYNAPSE 2.0**, the legacy `backend/fastapi_tft` service and static `.ckpt` files were completely replaced with a modular **FastAPI dual foundation-model inference engine** (`backend/app/services/chronos_service.py`) powered by Amazon's pretrained Chronos family:

| Dimension | SYNAPSE 1.0 (Previous TFT) | SYNAPSE 2.0 (Current Dual Chronos Engine) |
| :--- | :--- | :--- |
| **Forecasting Model(s)** | Single supervised `TemporalFusionTransformer` (`pytorch-forecasting`) | Dual selectable pretrained foundation models: **Amazon Chronos-2** (`amazon/chronos-2`, ~120M) + **Amazon Chronos-3** (`amazon/chronos-3-tiny`, ~25M / configurable `mini`) |
| **Learning Paradigm** | Static checkpoint (`tft_final_full_state.ckpt`) | **Zero-shot** pretrained time-series foundation models (auto-downloaded & cached) |
| **Historical Context** | `48` hourly observations | **`168` hourly observations** (7 days OHLCV) |
| **Forecast Horizon** | `24` hourly steps (`1h` frequency) | `24` hourly steps (`1h` frequency) with `10%`, `50%` (median), `90%` quantiles |
| **Supported Pairs** | Fixed 7 pairs | **8 core coins** (`BTC`, `ETH`, `BNB`, `SOL`, `XRP`, `DOGE`, `ADA`, `AVAX`) + **extended Binance USDT pairs** |
| **Model Comparison** | Single model only | Side-by-side **Compare Models** mode (Chronos-2 vs. Chronos-3 on the same chart & metrics) |
| **Historical Validation** | Manual / offline | Built-in **rolling-origin walk-forward backtester** (`MAE`, `RMSE`, `MAPE`, `wQL`, `Directional Accuracy`) with zero future leakage |
| **Memory Management** | Full `.ckpt` resident in RAM | **Lazy loading + single-model eviction** (`CHRONOS_MAX_LOADED_MODELS=1`) fitting within 2 GB free-tier RAM |
| **Forecast Visualization** | Full-range chart only | **Median-normalized trajectory sparklines** + clickable predicted `+1h..+24h` zone for **Zoomed Up/Down Variation** inspection |
| **AI Interpretation** | Dual Gemini keys + Ollama fallback; eager calls | **Centralized single-key Gemini (`gemini-3.5-flash-lite`)**, strictly on-demand, experience-tiered (`New` / `Intermediate` / `Professional`), plus inline **Ask AI** follow-ups |
| **News Pipeline** | Tri-API external news + AI tagging | **Offline local demonstration dataset** across 7 categories (zero external API/AI keys required) |

---

## End-to-End Prediction & Intelligence Pipeline

```text
Binance Public APIs (REST OHLCV + WebSocket Streams, with data-api.binance.vision mirror fallback)
        │
        ├──▶ FastAPI Market Data Hub (/api/v1/market/*, /ws/market)
        │         └── Shared in-memory ticker & kline cache (local WS daemon; REST on serverless)
        │
        └──▶ Preprocessing & Feature Alignment (168h Context → 24h Horizon, 1h Frequency)
                  │
                  ├──▶ Amazon Chronos-2 (amazon/chronos-2, ~120M params, Encoder-only Transformer)
                  ├──▶ Amazon Chronos-3 (amazon/chronos-3-tiny, ~25M params, Low-latency Foundation Model)
                  ├──▶ Rolling-Origin Walk-Forward Backtester (MAE, RMSE, MAPE, wQL, Dir. Acc)
                  └──▶ PELT Structural Regime Detector (ruptures RBF changepoints, duration & 24h vol)
                            │
                            ▼
                Next.js Server Actions (src/app/actions.ts + X-SYNAPSE-Key)
                            │
                            ▼ (Strictly On-Demand when user requests AI explanation)
                Centralized Gemini Service (src/lib/gemini.ts · GEMINI_API_KEY + gemini-3.5-flash-lite)
                  ├── Adapts depth to New / Intermediate / Professional tier
                  ├── Explains actual Chronos quantiles & PELT regime transitions
                  └── Never alters or fabricates numerical price targets
```

### Strict Model & AI Boundaries
- **Chronos-2 & Chronos-3** generate all numerical price targets, uncertainty bands (`10%–90%`), and quantile trajectories.
- **PELT (`ruptures`)** detects historical market regime changepoints (`bull`, `bear`, `neutral`), regime duration in hours, and realized 24h volatility.
- **Gemini** receives the genuine Chronos numerical output, spot reference price, and PELT telemetry solely to explain the forecast clearly—never inventing price numbers or overruling model outputs.
- **Graceful Degradation**: If Binance disconnects, cached data and connection badges appear; if Chronos inference is unavailable, the last cached forecast renders with a `stale` timestamp banner; if Gemini is unavailable or rate-limited, numerical Chronos forecasts still display cleanly with an explicit unavailable notice.

---

## Measured CPU Benchmarks

Validated locally on CPU (`torch`, `chronos-forecasting 3.0.0`, `168h` context → `24h` horizon, 3 rolling-origin walk-forward windows):

| Asset | Model | Load Time | Inference Latency | Process RSS | MAE | RMSE | MAPE | wQL |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `BTCUSDT` | Chronos-2 (120M) | 1,710 ms | 115.9 ms | 895.7 MB | $929.25 | $1,127.81 | 2.02% | 0.01258 |
| `BTCUSDT` | Chronos-3 (Tiny) | 747 ms | 137.0 ms | 561.2 MB | $881.79 | $1,062.28 | 1.91% | 0.01092 |
| `ETHUSDT` | Chronos-2 (120M) | 1,356 ms | 98.1 ms | 1,017.6 MB | $40.71 | $48.56 | 2.66% | 0.01956 |
| `ETHUSDT` | Chronos-3 (Tiny) | 770 ms | 138.8 ms | 592.4 MB | $38.70 | $46.93 | 2.53% | 0.01506 |
| `SOLUSDT` | Chronos-2 (120M) | 1,473 ms | 116.3 ms | 1,049.1 MB | $1.47 | $1.81 | 2.49% | 0.01777 |
| `SOLUSDT` | Chronos-3 (Tiny) | 755 ms | 131.8 ms | 606.2 MB | $1.47 | $1.85 | 2.49% | 0.01565 |

On **Vercel Hobby (2 GB RAM / 1 vCPU, Python 3.12)** with `CHRONOS_MAX_LOADED_MODELS=1`:
- `POST /api/v1/forecast` (`BTCUSDT`, Chronos-3): HTTP `200` in ~`2.7s`
- `POST /api/v1/forecast` (`ETHUSDT`, Chronos-2): HTTP `200` in ~`4.5s`
- `POST /api/v1/forecast/compare` (`SOLUSDT`, sequential Chronos-2 → evict → Chronos-3): HTTP `200` in ~`9.8s`

---

## Platform Features & Pages

- **Dashboard (`/`)**: Total portfolio valuation, core spot asset cards (`BTC`, `ETH`, `BNB`, `SOL`, `XRP`, `DOGE`, `ADA`, `AVAX`) with live sparklines, interactive multi-timeframe kline chart, on-demand Chronos-2 + PELT card, Firestore-synced watchlist, Fear & Greed Index, and custom Price Alerts.
- **Forecasting Studio (`/forecast`)**:
  - Selectable **Chronos-2**, **Chronos-3**, or **Compare Models** mode.
  - Highlighted `+1h → +24h` predicted region on the historical chart—clicking the shaded predicted area (or **Zoom +24h**) switches to a tightly scaled **Zoomed 24-Hour Predicted Variation** view so hourly up/down fluctuations aren't visually flattened by the wider 10%–90% cone.
  - Rolling-origin backtest metrics table (`MAE`, `RMSE`, `MAPE`, `wQL`, `Directional Accuracy`), PELT regime detector telemetry, and on-demand Gemini interpretation with inline **Ask AI**.
- **Market Explorer (`/markets` & `/markets/[symbol]`)**: Real-time Binance USDT pairs table with search, Gainers/Losers/Favorites filters, column sorting, detailed coin charts, on-demand Chronos forecast card, and on-demand Gemini market thesis.
- **Watchlist (`/watchlist`)**: Dedicated Firestore-synced watchlist with live spot telemetry and on-demand Gemini Watchlist Review.
- **Portfolio (`/portfolio`)**: Firestore-synced holdings CRUD, unrealized P&L, asset allocation donut chart, CSV/PDF export, per-asset Chronos forecasting, on-demand Gemini Portfolio Risk Review, and interactive Gemini Investment Planner.
- **Compare (`/compare`)**: Side-by-side comparison for 2–6 cryptocurrencies with 7-day normalized performance curves, Chronos-2 targets, and Gemini comparison.
- **Independent News (`/news` & `/news/[slug]`)**: Self-contained local demonstration research feed (`src/data/news.ts`) with featured stories, 7 category filters (`Bitcoin`, `Ethereum`, `Altcoins`, `DeFi`, `Regulation`, `Blockchain`, `Market Analysis`), live search, author metadata, reading-time badges, and related articles—clearly labeled as sample data and operating with zero external API calls.
- **AI Assistant (`/chat`)**: Dedicated full-length Gemini cryptocurrency analyst supporting interactive markdown Q&A and conversation history.
- **Notifications & Settings (`/notifications`, `/settings`)**: Alert history center, profile settings, Dark/Light theme switching, AI Experience Category selector, and 2FA toggle.
- **Authentication (`/auth/login`, `/auth/register`, `/auth/forgot-password`, `/landing`)**: Firebase Email/Password, Google OAuth, Password Recovery, onboarding AI Experience tier selection, and Email 2FA OTP verification.

---

## AI Architecture & User Experience Levels

- **Centralized Gemini Client (`src/lib/gemini.ts`)**: All AI features (Forecast interpretation, Portfolio Risk Review, Investment Planner, Coin Analysis, Comparison, Watchlist Review, Contextual Ask AI, and AI Chat) route through one server-side service configured with a single `GEMINI_API_KEY` and `GEMINI_MODEL` (`gemini-3.5-flash-lite`).
- **On-Demand Execution**: Neither Chronos forecasts nor Gemini analyses auto-fire on page mount; requests run only on explicit user clicks, avoiding unintended rate-limit exhaustion.
- **3 AI Response Categories**:
  - **`New`**: Plain-English explanations avoiding dense jargon.
  - **`Intermediate`** *(default)*: Balanced technical context & actionable takeaways.
  - **`Professional`**: Concise institutional-grade framing with risk/volatility focus.
  - Switchable anytime from the **desktop top navigation bar**, **mobile bottom dock**, registration flow, or Settings—persisted per user in Firestore/localStorage.
- **Inline Contextual Ask AI (`src/components/ai/ContextualAskAi.tsx`)**: Every AI output card includes an **Ask AI** button that expands an inline follow-up prompt right inside the card without overwriting the original output.
- **UI & Typography**: `Geist` for headings, navigation, and UI prose + `Inter` (`tabular-nums`) for prices, statistics, and tables, paired with theme-adaptive Dark (obsdian) & Light (crisp paper/white) surfaces and custom frameless `<SynapseLogo />`.

---

## Security & Privacy Architecture

- **Zero Exposed AI/SMTP/Backend Secrets**:
  - `GEMINI_API_KEY`, `EMAIL_USER`, `EMAIL_PASS`, `OTP_SIGNING_SECRET`, and `BACKEND_API_SECRET` are consumed **strictly server-side** (Next.js Server Actions in `src/app/actions.ts`, API routes in `src/app/api/2fa/*`, and FastAPI `backend/app/core/security.py`).
  - Frontend clients never receive `GEMINI_API_KEY` or `BACKEND_API_SECRET`.
- **Stateless Serverless 2FA OTP (`src/app/api/2fa/*`)**: Uses HMAC-SHA256 signed HTTP-only cookies (`OTP_SIGNING_SECRET`) so email OTP verification works reliably across stateless Vercel serverless invocations with no in-memory state loss.
- **Authenticated Inference Boundary**: FastAPI `POST` inference and evaluation routes verify the shared `X-SYNAPSE-Key` header against `BACKEND_API_SECRET`.
- **User Data Isolation (`firestore.rules`)**: Firestore rules enforce strict `request.auth.uid == userId` access control so users can only read and modify their own profile, portfolio, watchlist, alerts, and notifications.
- **Repository Hygiene**: `.env*` (except `.env.example`), `backend/.venv/`, `models/chronos_cache/`, and build artifacts are excluded via `.gitignore`. **Note**: A legacy pre-2.0 commit (`fa0f02f`) in git history previously included an old `README.md` example containing a hardcoded key before it was removed; ensure any old keys from prior project iterations are rotated in Google AI Studio.

---

## Technology Stack & Repository Structure

- **Frontend**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Recharts, Lucide Icons, `next-themes`, `react-markdown`, Firebase JS SDK (`firebase/auth`, `firebase/firestore`), Nodemailer.
- **Backend**: FastAPI, Uvicorn, Python 3.12, `chronos-forecasting >= 3.0.0`, PyTorch (`2.9.1+cpu` on Linux serverless), Pandas, NumPy, `ruptures` (PELT), `httpx`, `websockets`, `psutil`, Pydantic.

```text
SYNAPSE/
├── src/
│   ├── app/
│   │   ├── actions.ts              # Server Actions (Chronos proxy + centralized Gemini calls)
│   │   ├── api/2fa/                # Stateless HMAC Email OTP endpoints (send, verify, status)
│   │   ├── auth/                   # Login, Register (with AI tier), Forgot Password
│   │   ├── forecast/               # Dual Chronos-2/3 studio + Zoom +24h variation view
│   │   ├── markets/                # Spot pair explorer + [symbol] detail views
│   │   ├── portfolio/              # Holdings P&L, allocation chart, Gemini planner
│   │   ├── compare/                # Multi-coin comparison & Chronos targets
│   │   ├── news/                   # Independent local demo news feed & [slug] reader
│   │   ├── chat/                   # Dedicated Gemini AI Assistant
│   │   ├── watchlist/, notifications/, settings/, landing/
│   │   └── globals.css             # Geist/Inter tokens, light/dark themes, Gemini glow CSS
│   ├── components/
│   │   ├── ai/                     # CryptoPredictionCard (zoomable), AiAnalysisPanel, ContextualAskAi
│   │   ├── app-shell.tsx, header.tsx, sidebar.tsx, synapse-logo.tsx
│   ├── context/                    # AuthContext (Firebase + 2FA + experience tier), MarketDataContext
│   ├── data/news.ts                # Structured local demo news dataset
│   └── lib/                        # gemini.ts (centralized client), firebase.ts, experience.ts
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS, REST & WS routes
│   │   ├── core/                   # config.py, security.py (X-SYNAPSE-Key check)
│   │   ├── schemas/forecast.py     # Pydantic request/response contracts
│   │   └── services/
│   │       ├── chronos_service.py  # Chronos-2 & Chronos-3 lazy loader, inference, memory eviction
│   │       ├── evaluation.py       # Rolling-origin walk-forward backtester (zero leakage)
│   │       ├── market_data.py      # Binance REST + WS streamer + vision mirror fallback
│   │       └── regime.py           # PELT structural changepoint detector (ruptures)
│   ├── tests/test_forecasting.py   # End-to-end backend validation suite
│   ├── requirements.txt            # CPU PyTorch + Chronos dependencies
│   ├── vercel.json                 # Vercel Python Fluid Compute config (maxDuration: 300s)
│   └── Dockerfile                  # Container option for Docker-based hosts
├── public/                         # Theme-adaptive transparent logos & icons
├── .env.example                    # Complete non-secret environment template
├── DEPLOYMENT.md                   # Step-by-step deployment & Firebase guide
├── firestore.rules                 # Per-user Firestore security rules
└── vercel.json                     # Frontend Vercel function duration configuration
```

---

## API Endpoints Reference

### FastAPI Backend (`backend/app/main.py`)
- `GET /` & `GET /health` — Service health, active device (`cpu`/`cuda`), loaded models, and stream status.
- `GET /api/v1/models` — Metadata & attribution for Amazon Chronos-2 and Chronos-3.
- `GET /api/v1/market/status`, `/tickers`, `/pairs`, `/klines/{symbol}` — Binance market telemetry & historical candles.
- `WS /ws/market` — Live price stream relay (when running stateful FastAPI locally or in Docker).
- `POST /api/v1/forecast` *(requires `X-SYNAPSE-Key` if `BACKEND_API_SECRET` is set)* — Generates 24h quantile forecast (`chronos-2` or `chronos-3`), PELT regime telemetry, and optional rolling-origin evaluation.
- `POST /api/v1/forecast/compare` *(requires `X-SYNAPSE-Key`)* — Runs Chronos-2 and Chronos-3 sequentially on identical 168h data and returns comparison deltas & metrics.
- `POST /api/v1/evaluate` *(requires `X-SYNAPSE-Key`)* — Runs standalone rolling-origin backtesting.
- `POST /predict` *(requires `X-SYNAPSE-Key`)* — Legacy compatibility endpoint mapped to Chronos-2.

### Next.js App Routes (`src/app/api/`)
- `POST /api/2fa/send-otp` — Sends 6-digit verification code via Gmail SMTP (`nodemailer`) and issues an HMAC-signed cookie.
- `POST /api/2fa/verify-otp` — Validates submitted OTP against signed cookie.
- `GET /api/2fa/status` — Checks whether SMTP/2FA is configured on the server.

---

## Local Development & Testing

### 1. Environment Configuration
Copy `.env.example` to `.env.local` and fill in your credentials (never commit `.env.local`):
- **Firebase Web Config**: `NEXT_PUBLIC_FIREBASE_*`
- **Gemini AI**: `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`
- **SMTP 2FA**: `EMAIL_USER`, `EMAIL_PASS`, `OTP_SIGNING_SECRET`
- **Backend URL & Shared Key**: `BACKEND_API_URL=http://127.0.0.1:8000`, `NEXT_PUBLIC_BACKEND_URL=http://127.0.0.1:8000`, `BACKEND_API_SECRET`

### 2. Run the FastAPI Chronos Backend
```bash
uv venv backend/.venv --python 3.12
uv pip install --python backend/.venv/Scripts/python.exe -r backend/requirements.txt
backend/.venv/Scripts/uvicorn.exe backend.app.main:app --host 0.0.0.0 --port 8000
```

### 3. Run the Next.js Frontend
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### 4. Validation & Build Checks
```bash
# Backend Chronos-2, Chronos-3, PELT & rolling-origin evaluation tests
backend/.venv/Scripts/python.exe -m pytest backend/tests/test_forecasting.py -v

# Frontend linting & production build
npm run lint
npm run build
```

---

## Deployment Architecture (Free Tier)

SYNAPSE 2.0 is deployed completely on free-tier infrastructure:

1. **Frontend (`synapse-2` on Vercel Hobby)**:
   - Root directory `./`, Next.js 16 App Router.
   - Server Actions communicate server-to-server with `BACKEND_API_URL` using `BACKEND_API_SECRET`, while `NEXT_PUBLIC_BACKEND_URL` is left unset in serverless production so browsers stream live tickers directly from Binance WebSockets.
2. **Backend (`synapse-backend` on Vercel Hobby Python Runtime)**:
   - Root directory `backend/`, framework `fastapi`, `VERCEL_SUPPORT_LARGE_FUNCTIONS=1` (supports up to 5 GB function bundle), Fluid Compute (`maxDuration: 300s`), CPU-only PyTorch wheels, `/tmp/chronos_cache`, and `CHRONOS_MAX_LOADED_MODELS=1` so both Chronos-3 and Chronos-2 run comfortably inside 2 GB RAM.
3. **Database & Auth (Firebase)**: Existing Firebase Auth + Cloud Firestore project with `firestore.rules` and Vercel authorized domains configured in Firebase Console.

See [DEPLOYMENT.md](./DEPLOYMENT.md) and [.env.example](./.env.example) for step-by-step setup variables and troubleshooting.

---

## Model Attribution & License

- **Amazon Chronos-2 & Chronos-3**: `amazon/chronos-2`, `amazon/chronos-3-tiny`, and `amazon/chronos-3-mini` are pretrained time-series foundation models developed and released by **Amazon** ([Chronos-2](https://huggingface.co/amazon/chronos-2), [Chronos-3 Tiny](https://huggingface.co/amazon/chronos-3-tiny), [Chronos-3 Mini](https://huggingface.co/amazon/chronos-3-mini)). SYNAPSE 2.0 did not train these foundation models.
- **SYNAPSE 2.0 Contributions**: Binance OHLCV ingestion & mirror fallback pipeline, FastAPI dual-model adapter & memory management, PELT structural regime detection, rolling-origin walk-forward evaluator, interactive zoomed-variation Next.js UI, and grounded on-demand Gemini interpretation layer.
- **Usage**: Currently intended for personal, academic, and research demonstration purposes only; forecasts are statistical model outputs, not financial advice.
