# 🧠 SYNAPSE — Advanced Crypto Intelligence Platform

SYNAPSE is a premium, full-stack Fintech SaaS dashboard meticulously engineered with **Next.js 15+**, **FastAPI**, **Firebase**, and **Hybrid AI Architecture**. It provides institutional-grade market insights, predictive analytics using Temporal Fusion Transformers (TFT), and an advanced AI reasoning layer for retail investors.

![SYNAPSE Banner](https://img.shields.io/badge/SYNAPSE-Crypto%20Intelligence-0ea5e9?style=for-the-badge&logo=codeforces&logoColor=white)
![Tech Stack](https://img.shields.io/badge/Next.js%2015-FastAPI-black?style=for-the-badge&logo=nextdotjs&logoColor=white)
![AI Models](https://img.shields.io/badge/Gemini%201.5%20Pro-TFT%20Model-4285F4?style=for-the-badge&logo=google-gemini&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-f5820d?style=for-the-badge&logo=firebase&logoColor=white)

---

## ✨ Features

### 🤖 Hybrid AI Intelligence
*   **Dual-Model Forecasting**: Combines deep learning (TFT) for price prediction with LLM reasoning (Gemini) for market sentiment.
*   **Intelligent Chatbot**: A sophisticated Senior Market Analyst persona that maintains conversation history and provides data-backed insights.
*   **Ollama Fallback**: Robust architecture that switches to local LLMs (Llama 3.1) if cloud quotas are reached.

### 📊 Real-time Market Analytics
*   **Live Stream**: WebSocket-integrated Binance price tracking for 12+ major coin pairs.
*   **Price Forecasting**: 24-hour hourly price projections with confidence intervals and trend analysis.
*   **Advanced News Engine**: Multi-source news aggregator (CryptoCompare, CoinGecko, NewsAPI) with smart caching and category filtering.

### 💼 Portfolio Management
*   **Smart Tracking**: Real-time P&L calculation and asset distribution visualization.
*   **Risk Analysis**: AI-generated portfolio health reports, diversification scores, and strategic optimization suggestions.
*   **Secure Infrastructure**: Per-user data isolation via Firebase Firestore and secure 2FA authentication.

---

## 🛠️ Technical Architecture

### Frontend (Next.js)
*   **Framework**: Next.js 15+ (App Router) with React Server Components.
*   **Styling**: TailwindCSS 4 with custom glassmorphism components.
*   **State & Auth**: Firebase Authentication & Real-time Context API.
*   **Charts**: D3-powered Recharts for high-performance data visualization.

### Backend (FastAPI & ML)
*   **Engine**: FastAPI high-concurrency Python backend.
*   **ML Model**: Temporal Fusion Transformer (TFT) implemented in PyTorch for time-series forecasting.
*   **Services**: Robust News Service with multi-source fallback and TTL-based caching.

---

## 🚀 Getting Started

### 1. Prerequisites
*   Node.js v20+
*   Python 3.10+ (for backend)
*   Git

### 2. Environment Configuration
Create a `.env.local` in the root directory:

```env
# Gemini API Keys (Fallback Rotation)
GEMINI_API_KEY_1=your_primary_key
GEMINI_API_KEY_2=your_fallback_key

# Firebase Config
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...

# Backend Integration
TFT_API_URL=http://127.0.0.1:8000

# Local AI (Optional)
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b
```

### 3. Installation

**Setup Frontend:**
```bash
npm install
npm run dev
```

**Setup Backend:**
```bash
cd backend/fastapi_tft
python -m venv venv
source venv/bin/activate # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

---

## 📁 Project Structure

```text
├── src/
│   ├── app/           # App Router (Pages & Server Actions)
│   ├── components/    # UI Components (Sidebar, Charts, Guards)
│   ├── context/       # Auth & Theme Context
│   └── services/      # AI Cache & External API Wrappers
├── backend/
│   ├── fastapi_tft/   # Inference Service (FastAPI)
│   └── services/      # News & Data Processing Logic
└── models/            # Trained Weights (TFT_Full_State.ckpt)
```

---

## 🤝 Roadmap & Future
- [x] Hybrid Gemini/TFT Forecast Pipeline
- [x] Multi-source News Aggregator
- [x] 2FA Implementation
- [ ] Portfolio Backtesting Engine
- [ ] On-chain Sentiment Analysis Integration

---

## 📄 License
Distributed under the MIT License. Developed for advanced financial intelligence and portfolio management.

---

**Built with ❤️ for the next generation of crypto traders.**
