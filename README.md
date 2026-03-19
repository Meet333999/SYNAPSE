# 🧠 SYNAPSE — Crypto Intelligence Platform

A full-stack, AI-powered fintech SaaS dashboard built with **Next.js 16**, **Firebase**, **Binance API**, and **Google Gemini AI**.

![SYNAPSE](https://img.shields.io/badge/SYNAPSE-Crypto%20Intelligence-blue?style=for-the-badge&logo=bitcoin)
![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-orange?style=for-the-badge&logo=firebase)
![Gemini AI](https://img.shields.io/badge/Gemini-AI%20Powered-4285F4?style=for-the-badge&logo=google)

---

## ✨ Features

| Section | Features |
|---------|----------|
| 🔐 **Auth** | Email/Password + Google OAuth, per-user data isolation |
| 📊 **Dashboard** | Live Binance WebSocket prices, sparkline charts, interactive AreaChart |
| 💼 **Portfolio** | CRUD assets stored in Firestore, real-time P&L, AI analysis, TFT-PELT predictions |
| 📈 **Markets** | 12 live coin pairs, sortable columns, search |
| 📰 **News** | Gemini AI sentiment tagging (Bullish/Bearish/Neutral) |
| 🤖 **AI Chat** | Gemini 1.5 Flash chatbot with conversation history |
| ⚙️ **Settings** | Theme toggle (dark/light), notification preferences |

---

## 🛠️ Tech Stack

- **Frontend**: Next.js 16 (App Router), TypeScript, TailwindCSS 4
- **UI**: Custom ShadCN-style components, Recharts, Framer Motion
- **Backend**: Firebase Auth + Firestore
- **APIs**: Binance WebSocket & REST, Google Gemini API
- **ML**: TFT-PELT model (mocked — replace with real endpoint)

---

## 🚀 Getting Started on a New Machine

### Prerequisites

Make sure you have these installed:
- [Node.js](https://nodejs.org/) v18 or higher (`node -v` to check)
- [Git](https://git-scm.com/) (`git --version` to check)

---

### Step 1 — Clone the Repository

```bash
git clone https://github.com/Meet333999/SYNAPSE.git
cd SYNAPSE
```

---

### Step 2 — Install Dependencies

```bash
npm install
```

---

### Step 3 — Set Up Environment Variables

Create a `.env.local` file in the project root:

```bash
# Windows
copy NUL .env.local

# macOS / Linux
touch .env.local
```

Open `.env.local` and paste the following with your real values:

```env
# Google Gemini API
GEMINI_API_KEY=AIzaSyCQekSzp_AIz2M56ppwD_uwHpdPRRsQMqc

# Firebase Configuration
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyD1vP3Hy9fvmQq22xNWKrlT0wweeErSS_4
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=synapse-7b21d.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=synapse-7b21d
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=synapse-7b21d.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=145755516087
NEXT_PUBLIC_FIREBASE_APP_ID=1:145755516087:web:808b039f2b1f814ca0f132
```

> ⚠️ **Never commit `.env.local` to Git** — it's already in `.gitignore`.

---

### Step 4 — Configure Firebase (one-time setup)

In the [Firebase Console](https://console.firebase.google.com/project/synapse-7b21d):

1. **Authentication** → Sign-in methods → Enable **Email/Password** and **Google**
2. **Firestore Database** → Create database → Start in **test mode**
3. **Firestore → Rules** → Replace with secure rules:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

---

### Step 5 — Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

You'll be redirected to the **Login page** → Create an account → Start using SYNAPSE!

---

## 📁 Project Structure

```
src/
├── app/
│   ├── auth/          # Login & Register pages
│   ├── portfolio/     # Portfolio page (Firestore-backed)
│   ├── markets/       # Live markets table
│   ├── news/          # News with AI sentiment
│   ├── chat/          # Gemini AI chatbot
│   ├── settings/      # User settings
│   ├── actions.ts     # Server Actions (Gemini API)
│   └── page.tsx       # Dashboard
├── components/
│   ├── sidebar.tsx    # Fixed sidebar nav
│   ├── header.tsx     # Top header bar
│   ├── app-shell.tsx  # Layout wrapper
│   ├── auth-guard.tsx # Route protection
│   └── sparkline.tsx  # Mini chart component
├── context/
│   └── AuthContext.tsx # Firebase Auth context
└── lib/
    └── firebase.ts     # Firebase initialization
```

---

## 🔧 Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Run production build |
| `npm run lint` | Lint the codebase |

---

## 🌐 Deployment

### Deploy to Vercel (Recommended)

1. Push your code to GitHub (already done ✅)
2. Go to [vercel.com](https://vercel.com) → Import your repo
3. Add all `.env.local` variables in **Project Settings → Environment Variables**
4. Click **Deploy**

---

## 🤝 Hybrid AI Architecture

SYNAPSE now supports a hybrid decision pipeline:

1. Real-time Binance market data (primary truth)
2. Optional TFT FastAPI signal (`/predict`)
3. Gemini reasoning layer for portfolio-aware recommendations

This prevents over-reliance on either model inference or LLM-only opinions.

## 🧩 FastAPI TFT Service

Run the inference backend from:

`backend/fastapi_tft`

Set these env variables in the Next.js app when using the service:

- `TFT_API_URL=http://127.0.0.1:8000`
- `GEMINI_API_KEY=<analysis key>`
- `GEMINI_CHAT_API_KEY=<chat key>`

The frontend/server actions continue to work if TFT is unavailable; model output is treated as an optional weak signal.

## 📝 Notes

- **Binance API**: No API key required for public market data endpoints
- **TFT-PELT Model**: Currently mocked. Replace `getPredictionAction` in `src/app/actions.ts` with your real ML endpoint
- **News**: Currently using mock data. Integrate [CryptoPanic API](https://cryptopanic.com/developers/api/) or [NewsAPI](https://newsapi.org/) by updating `src/app/news/page.tsx`

---

## 📄 License

MIT License — built for educational and portfolio purposes.
