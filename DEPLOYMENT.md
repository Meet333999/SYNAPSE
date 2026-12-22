# SYNAPSE 2.0 — Complete Public Deployment Guide

Architecture overview:
- **Frontend**: **Vercel Hobby** (Next.js 16 App Router, Server Actions, stateless HMAC 2FA API routes, local News dataset)
- **Authentication & Database**: **Existing Firebase Project** (Firebase Auth Email/Password + Google OAuth, Cloud Firestore)
- **AI Intelligence**: **Centralized Gemini API** (`GEMINI_API_KEY`, server-side only)
- **Market Data**: **Binance Public REST & WebSocket APIs** (with automatic `data-api.binance.vision` mirror fallback)
- **Chronos Forecasting Backend**: **Vercel Hobby Python Runtime (FastAPI — Free 2 GB RAM / 300s Fluid Compute)** or an optional **Docker Host** running **FastAPI + Amazon Chronos-2 & Chronos-3**

> **Free-Tier Deployment Note**: HuggingFace Spaces now restricts Docker/Gradio Spaces to PRO accounts. In active production, `synapse-backend` runs natively on **Vercel Hobby** (`Root Directory: backend`, `Framework: FastAPI`, `VERCEL_SUPPORT_LARGE_FUNCTIONS=1`, `CHRONOS_CACHE_DIR=/tmp/chronos_cache`, `CHRONOS_MAX_LOADED_MODELS=1`, `INFERENCE_TIMEOUT_SECONDS=120`) with `NEXT_PUBLIC_BACKEND_URL` left unset on the frontend so browsers connect straight to Binance WebSockets. Keep Step 2 below only if deploying to a self-hosted Docker or paid Space environment.

---

## Memory & Free-Tier Verification Summary

Measured directly on CPU (`torch`, `chronos-forecasting`):
- **Amazon Chronos-3 Tiny (`amazon/chronos-3-tiny`)**: ~561–606 MB RSS (`CHRONOS_MAX_LOADED_MODELS=1`)
- **Amazon Chronos-2 (`amazon/chronos-2`)**: ~896–1,049 MB RSS (`CHRONOS_MAX_LOADED_MODELS=1`)
- Hosts capped at 512 MB RAM (e.g., Render Free Web Service) OOM-kill PyTorch + Chronos-2. **HuggingFace Spaces Free CPU Basic (16 GB RAM)** handles both models sequentially with headroom to spare.

---

## Step 1 — GitHub Repository Preparation

1. Verify `.env.local`, `node_modules/`, `.next/`, `backend/.venv/`, and `models/chronos_cache/` are **not** tracked (`git status`).
2. Confirm no secrets exist in any committed file (`.env.example` contains variable names only).
3. Push your clean repository to GitHub (e.g. `https://github.com/<you>/synapse-2.0`).

---

## Step 2 — FastAPI Backend Hosting on HuggingFace Spaces (Free Docker SDK)

1. Visit **https://huggingface.co/spaces** and click **Create new Space**.
2. Fill in:
   - **Space name**: `synapse-backend`
   - **License**: MIT / Apache-2.0
   - **Select the Space SDK**: **Docker** → **Blank**
   - **Space hardware**: **CPU basic · 2 vCPU · 16 GB · FREE**
   - **Visibility**: **Public** *(required so Vercel Hobby can call your Space URL cleanly without proxy auth)*
3. Clone your new HuggingFace Space repository locally (or connect via Git remote), and add:
   - Root **`Dockerfile`** (copy `backend/Dockerfile` to `Dockerfile` in the Space root)
   - Root **`.dockerignore`** (copy `.dockerignore`)
   - **`backend/`** folder (`backend/app/`, `backend/requirements.txt`, `backend/__init__.py`) — omit `backend/.venv/`
   - Root **`README.md`** in the Space containing this HuggingFace metadata header at the very top:
     ```yaml
     ---
     title: SYNAPSE 2.0 Forecasting Backend
     sdk: docker
     app_port: 7860
     ---
     ```
4. Push to the HuggingFace Space repository and wait for the Docker build status to turn **Running**.
5. Copy your public Space base URL:
   - Format: `https://<your-hf-username>-synapse-backend.hf.space` *(click **⋮ → Embed this Space** if unsure of the exact `.hf.space` direct URL)*.
6. Verify health endpoint in browser or curl:
   - `GET https://<your-hf-username>-synapse-backend.hf.space/health` → should return `{"status":"ok", ...}`.

---

## Step 3 — FastAPI Backend Environment Configuration (HuggingFace Spaces)

In your HuggingFace Space → **Settings → Variables and secrets**:

**Variables:**
- `CHRONOS2_MODEL_ID` = `amazon/chronos-2`
- `CHRONOS3_MODEL_ID` = `amazon/chronos-3-tiny`
- `CHRONOS_CACHE_DIR` = `/tmp/chronos_cache`
- `CHRONOS_DEVICE` = `cpu`
- `CHRONOS_MAX_LOADED_MODELS` = `1`
- `FORECAST_CACHE_TTL_SECONDS` = `900`
- `INFERENCE_TIMEOUT_SECONDS` = `55`
- `CORS_ORIGINS` = `https://<your-vercel-domain>.vercel.app,http://localhost:3000` *(update once Step 4 gives you your exact Vercel domain!)*

**Secrets:**
- `BACKEND_API_SECRET` = `<paste a strong random 32+ char string>` *(guards `POST /api/v1/forecast*` & `/api/v1/evaluate` via `X-SYNAPSE-Key`)*

---

## Step 4 — Vercel Project Creation (Frontend)

1. Visit **https://vercel.com/new** and import your GitHub repository.
2. Settings:
   - **Framework Preset**: Next.js
   - **Root Directory**: `./`
   - **Build Command**: `npm run build` *(default)*
   - **Install Command**: `npm install` *(default)*
3. Wait to click **Deploy** until Step 5 environment variables are added (or redeploy right after adding them).

---

## Step 5 — Vercel Environment Variable Configuration

In **Vercel Project → Settings → Environment Variables** (apply to **Production** & **Preview**):

| Category | Variable | Value / Source |
| :--- | :--- | :--- |
| **Firebase** | `NEXT_PUBLIC_FIREBASE_API_KEY` | From `.env.local` / Firebase Console |
| **Firebase** | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | From `.env.local` / Firebase Console |
| **Firebase** | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | From `.env.local` / Firebase Console |
| **Firebase** | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | From `.env.local` / Firebase Console |
| **Firebase** | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | From `.env.local` / Firebase Console |
| **Firebase** | `NEXT_PUBLIC_FIREBASE_APP_ID` | From `.env.local` / Firebase Console |
| **Gemini** | `GEMINI_API_KEY` | Server-only key from Google AI Studio |
| **Gemini** | `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| **SMTP / 2FA** | `EMAIL_USER` | Your Gmail address from `.env.local` |
| **SMTP / 2FA** | `EMAIL_PASS` | 16-char Gmail App Password from `.env.local` |
| **SMTP / 2FA** | `OTP_SIGNING_SECRET` | Random 32+ char hex/string for stateless OTP cookies |
| **Backend** | `BACKEND_API_URL` | `https://<your-hf-username>-synapse-backend.hf.space` |
| **Backend** | `NEXT_PUBLIC_BACKEND_URL` | `https://<your-hf-username>-synapse-backend.hf.space` |
| **Backend** | `BACKEND_API_SECRET` | Exact same secret configured in HuggingFace Space |

Click **Deploy** (or **Redeploy** without build cache) and note your assigned production URL (e.g., `https://synapse-2.vercel.app`).

---

## Step 6 — Frontend / Backend Connection Check

1. Once you have your live Vercel URL, return to **HuggingFace Space → Settings → Variables** and ensure `CORS_ORIGINS` contains your exact Vercel URL (`https://your-app.vercel.app`) without a trailing slash.
2. Notice: `BACKEND_API_URL` is used strictly by Next.js Server Actions (`src/app/actions.ts`, keeping `BACKEND_API_SECRET` hidden from client JS), while `NEXT_PUBLIC_BACKEND_URL` is used only for live ticker WebSocket streaming (`/ws/market`), which automatically falls back to Binance `wss://stream.binance.com:9443` if unreachable.

---

## Step 7 — Firebase Domain & Security Rules Configuration

1. Visit **https://console.firebase.google.com** and open your existing SYNAPSE project.
2. **Authorized Domains**:
   - Navigate to **Authentication → Settings → Authorized domains**.
   - Keep `localhost` and `127.0.0.1`.
   - Click **Add domain** and add `<your-vercel-domain>.vercel.app` (plus any custom domain).
3. **Authentication Providers**:
   - Verify **Email/Password** and **Google** remain enabled under **Authentication → Sign-in method**.
4. **Firestore Security Rules**:
   - Navigate to **Firestore Database → Rules** and verify/publish the rules from `firestore.rules` in this repo so every user can read/write **only** their own `users/{userId}` document and `portfolio`, `watchlist`, `alerts`, and `notifications` subcollections.

---

## Step 8 — Gemini Configuration Check

1. Obtain or verify your key at **https://aistudio.google.com/apikey**.
2. Confirm `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite` are saved in Vercel Environment Variables (**never** prefixed with `NEXT_PUBLIC_`).
3. Note: Gemini calls only execute on explicit button/chat clicks (`Run`/`Explain with Gemini`, `Gemini Review`, `Ask AI`, `/chat`), minimizing rate-limit consumption on free-tier keys.

---

## Step 9 — Production Testing Checklist

Run these smoke checks on your live `https://<your-app>.vercel.app` deployment:

1. **Auth & Onboarding**: Sign up with Email + Password (select an AI Response Category: `New` / `Intermediate` / `Professional`), verify 6-digit email OTP succeeds across Vercel serverless requests, and verify Google Sign-In works.
2. **Security Isolation**: Confirm logged-in user sees only their own portfolio and watchlist; verify `view-source` / DevTools Network contains zero occurrences of `GEMINI_API_KEY`, `EMAIL_PASS`, `OTP_SIGNING_SECRET`, or `BACKEND_API_SECRET`.
3. **Live Market Data**: Confirm Dashboard & Markets show live Binance tickers and candlestick charts without console WebSocket errors.
4. **On-Demand Forecasting**: Open `/forecast`, click **Run Forecast** for `BTCUSDT` (`chronos-2` and `chronos-3`), verify 24h quantile cones and PELT regimes load cleanly, then click **Explain Forecast with Gemini** and test **Ask AI** follow-up questions.
5. **Independent News**: Open `/news` and click an article to verify search, filtering, and reader view work offline with zero external requests.
6. **AI Response Category**: Switch category from the desktop top navbar (or mobile bottom dock `AI Level`) and verify it persists in Settings after page reload.

---

## Step 10 — Troubleshooting

- **Google Login says `auth/unauthorized-domain`**: Add your `.vercel.app` (and preview/custom) domain in Firebase Console → Authentication → Authorized domains.
- **2FA OTP returns `No active OTP challenge found`**: Verify `OTP_SIGNING_SECRET` is set consistently in Vercel Environment Variables and cookies are enabled (HTTPS required in production).
- **Binance HTTP 451 or empty candles on backend**: The backend automatically falls back from `api.binance.com` to `data-api.binance.vision`; check `/health` → `marketStream` on your HuggingFace Space logs.
- **First Chronos forecast takes >50s or returns 504 on Vercel**: Cold HuggingFace Space wakeups + initial HuggingFace weight downloads can take 30–60s on first run. Call `/health` or run Chronos-3 once to warm `/tmp/chronos_cache`; subsequent forecasts use cached weights and complete quickly (`vercel.json` gives Server Actions 60s maxDuration on Hobby).
- **CORS error on `/ws/market`**: Ensure `CORS_ORIGINS` on HuggingFace Spaces includes your exact `https://...vercel.app` URL with no trailing `/`.
