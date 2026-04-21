# 🧠 SYNAPSE — Advanced Crypto Intelligence Platform

**SYNAPSE** is a premium, full-stack Fintech SaaS dashboard meticulously engineered to provide institutional-grade market insights to retail investors. By merging deep learning for time-series forecasting (Temporal Fusion Transformers) with advanced Large Language Model reasoning (Google Gemini / Ollama), SYNAPSE delivers a holistic, intelligent trading assistant experience.

![SYNAPSE Banner](https://img.shields.io/badge/SYNAPSE-Crypto%20Intelligence-0ea5e9?style=for-the-badge&logo=codeforces&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js%2016-App%20Router-black?style=for-the-badge&logo=nextdotjs&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-TFT%20Model-EE4C2C?style=for-the-badge&logo=pytorch&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-f5820d?style=for-the-badge&logo=firebase&logoColor=white)

---
## 2 minute Demo Video
https://drive.google.com/file/d/1nqa69XSCPixKEGJ5ye1AZHdi6XSu_x6e/view?usp=sharing

## ✨ Core Features

### 🤖 1. Hybrid AI Intelligence
SYNAPSE employs a sophisticated Dual-Model Forecasting Architecture:
*   **Temporal Fusion Transformers (TFT):** A PyTorch-based neural network model evaluates historical price data to generate robust 24-hour predictive intervals (quantiles).
*   **LLM Reasoning Layer (Gemini / Ollama):** Analyzes the TFT numerical output alongside real-time market sentiment to produce actionable insights and confidence scores.
*   **AI Chat Assistant:** A built-in "Senior Market Analyst" chatbot capable of interpreting portfolio health and answering granular market questions, falling back to local Llama 3.1 if API quotas are exceeded.

### 📊 2. Real-Time Market Analytics
*   **Live Binance Integration:** Streams real-time WebSocket data for over a dozen major trading pairs (BTC, ETH, SOL, AVAX, etc.).
*   **Interactive Sparklines & Charts:** Provides fluid, interactive D3-powered (Recharts) data visualization for asset tracking.
*   **Advanced Target Projections:** Formats AI-predicted target projections seamlessly into the UI.

### 💼 3. Comprehensive Portfolio Management
*   **Dynamic Tracking:** Live calculation of your portfolio's Profit & Loss (P&L), complete with visual asset distribution logic.
*   **Automated Risk Analysis:** Employs AI to assess concentration risk, structural inefficiencies, and diversification strategies tailored to your exact holdings.
*   **Cloud Synchronization:** Persists your portfolio composition and profile securely to Firebase Firestore in real-time.

### 📰 4. Multi-Source Financial News Aggregator
*   **Tri-API Failover:** Fetches, aggregates, and categorizes breaking crypto news from `CryptoCompare`, `CoinGecko`, and `NewsAPI`.
*   **Intelligent Caching:** Implements TTL-based backend caching to dramatically reduce API rate limits and improve dashboard load times.
*   **Algorithmic Tagging:** Automatically categorizes articles into sectors (Bitcoin, Ethereum, DeFi, NFTs, Regulation).

### 🔐 5. Institutional-Grade Security
*   **Dual-Factor Authentication (2FA):** Mandatory OTP delivered via Nodemailer integration ensures accounts remain secure.
*   **Role-Based Firestore Rules:** Secures database operations preventing cross-user data spillage.

---

## 🛠️ Technology Stack

**Frontend Environment:**
- **Framework:** Next.js 16 (App Router paradigm)
- **UI Components:** React 19, Radix UI Primitives, Framer Motion
- **Styling:** TailwindCSS 4 (Dark / Light Mode native)
- **Data Visualization:** Recharts
- **State Mgmt:** Zustand + Context API

**Backend & Inference Engine:**
- **Server:** FastAPI (High concurrency Python ASGI)
- **Machine Learning:** PyTorch, PyTorch Forecasting (TFT)
- **Data Manipulation:** Pandas & NumPy

**Cloud Infrastructure & APIs:**
- **Database & Auth:** Firebase App / Auth / Firestore
- **LLMs:** Google Generative AI (Gemini Flash/Pro), Local Ollama (Llama 3.1)
- **Market Data:** Binance Public REST / WebSocket WS

---
<!--
## 🚀 Installation & Setup Guide

### 1. Prerequisites
Ensure you have the following installed on your machine:
*   **Node.js 20+**
*   **Python 3.10+** (For the forecasting backend)
*   **Git**

### 2. Clone the Repository
```bash
git clone https://github.com/Meet333999/SYNAPSE.git
cd SYNAPSE
```

### 3. Environment Variables (`.env.local`)
Create a `.env.local` file in your root Next.js directory. Fill in your respective keys:

```env
# AI Model Keys (Includes Fallback Rotation)
GEMINI_API_KEY_1=your_primary_gemini_key
GEMINI_API_KEY_2=your_fallback_gemini_key

# Firebase SDK Setup
NEXT_PUBLIC_FIREBASE_API_KEY=your_firebase_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_firebase_auth_domain
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_firebase_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_bucket
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id

# 2FA Email Configuration (Nodemailer)
EMAIL_USER=your_smtp_email
EMAIL_PASS=your_smtp_app_password

# Machine Learning Backend
TFT_API_URL=http://127.0.0.1:8000

# Local LLM Fallback (Ollama)
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b
```

### 4. Running the Frontend (Next.js Node)
```bash
# Install dependencies
npm install

# Start the development server
npm run dev
```
*Frontend will be running on `http://localhost:3000`*

### 5. Running the AI Inference Backend (FastAPI Python)
The platform features an asynchronous Python backend that manages machine learning predictions and robust news aggregation.

```bash
cd backend/fastapi_tft

# Create a virtual environment
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# Mac/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Boot the FastAPI uvicorn server
uvicorn app.main:app --reload --port 8000
```
*Backend will be running on `http://127.0.0.1:8000`. You can test health via `/health`.*

---
-->
## 📁 System Architecture

```text
SYNAPSE/
├── src/
│   ├── app/                # Next.js Server Pages & API Actions (actions.ts)
│   ├── components/         # Modular React components (Charts, AppShell, Nav)
│   ├── context/            # AuthContext and Providers
│   └── services/           # Services (AI-cache structure, Ollama routing)
├── backend/
│   ├── fastapi_tft/app/    # FastAPI prediction service & News routing
│   │   ├── main.py
│   │   ├── predictor.py    # PyTorch TFT inference logic
│   │   └── schemas.py      # Pydantic data validation
│   └── services/           # Shared Python domain services
└── models/                 # Cached PyTorch Model Weights (.ckpt)
```

---

## 🗺️ Engineering Roadmap
- [X] Deploy TFT-based Time-Series Forecasting
- [X] Multi-Key LLM Fallback Mechanism
- [X] Local LLM (Ollama) Safety Net integration
- [X] Responsive Modern UI with Dark Mode Native Integration
- [ ] Implement Historical Portfolio Backtesting Engine
- [ ] Connect On-chain Liquidity Data Visualizations
- [ ] Native Mobile Application wrapper

---

## 📄 License & Usage
currently not for used by others, It represents a state-of-the-art approach to merging traditional quantitative algorithms with large language models. **Built for the next generation of risk-managed crypto traders.**
