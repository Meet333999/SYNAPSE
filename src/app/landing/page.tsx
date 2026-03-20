"use client"

import Link from "next/link"
import { useState, useEffect } from "react"
import {
  Zap, Brain, TrendingUp, BarChart2, Target, ShieldCheck,
  ChevronRight, ArrowUpRight, ArrowDownRight
} from "lucide-react"

const FEATURES = [
  {
    icon: Brain,
    color: "text-purple-400",
    bg: "bg-purple-500/10 border-purple-500/20",
    title: "AI Portfolio Analysis",
    desc: "Ollama-powered local LLM analyzes your holdings and gives color-coded risk ratings, diversification scores, and rebalancing suggestions.",
  },
  {
    icon: TrendingUp,
    color: "text-blue-400",
    bg: "bg-blue-500/10 border-blue-500/20",
    title: "TFT Price Forecasting",
    desc: "Temporal Fusion Transformer model trained on Binance data provides 24-hour predictions validated by AI — with ✅ or ⚠️ confidence badges.",
  },
  {
    icon: BarChart2,
    color: "text-green-400",
    bg: "bg-green-500/10 border-green-500/20",
    title: "Live Market Insights",
    desc: "Real-time WebSocket data for 400+ Binance USDT pairs, side-by-side comparisons, fear & greed index, and AI sentiment on news.",
  },
  {
    icon: Target,
    color: "text-yellow-400",
    bg: "bg-yellow-500/10 border-yellow-500/20",
    title: "AI Investment Planner",
    desc: "Enter your budget, risk level, and timeline — get a full allocation plan with entry/exit strategies, visual pie chart, and risk notes.",
  },
]

const STATS = [
  { label: "Coins Tracked", value: "400+" },
  { label: "AI Models", value: "2" },
  { label: "Data Source", value: "Binance" },
  { label: "Latency", value: "< 100ms" },
]

// Live BTC price ticker
function BTCTicker() {
  const [price, setPrice] = useState<number | null>(null)
  const [change, setChange] = useState(0)
  const [prev, setPrev] = useState<number | null>(null)

  useEffect(() => {
    const ws = new WebSocket("wss://stream.binance.com:9443/ws/btcusdt@miniTicker")
    ws.onmessage = (ev) => {
      const d = JSON.parse(ev.data)
      const p = parseFloat(d.c)
      setPrev(prev => (prev === null ? p : prev))
      setPrice(p)
      setChange(parseFloat(d.P))
    }
    return () => ws.close()
  }, [])

  if (!price) return <span className="text-muted-foreground">Loading BTC…</span>
  const isUp = change >= 0
  return (
    <span className="inline-flex items-center gap-2 text-sm font-mono">
      <span className="font-bold text-foreground">${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
      <span className={`flex items-center gap-0.5 text-xs font-semibold ${isUp ? "text-green-400" : "text-red-400"}`}>
        {isUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
        {Math.abs(change).toFixed(2)}%
      </span>
    </span>
  )
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      {/* Nav */}
      <nav className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <span className="font-bold text-xl gradient-text">SYNAPSE</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/auth/login" className="px-4 py-2 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
              Sign In
            </Link>
            <Link href="/auth/register" className="px-4 py-2 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors">
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative max-w-6xl mx-auto px-4 pt-20 pb-16 text-center">
        {/* Background glow */}
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-blue-600/8 blur-3xl" />
          <div className="absolute top-1/3 right-1/4 w-[300px] h-[300px] rounded-full bg-purple-600/6 blur-3xl" />
        </div>

        {/* Live BTC badge */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-border/60 bg-secondary/40 text-xs text-muted-foreground mb-8">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-green-500" />
          BTC Live: <BTCTicker />
        </div>

        <h1 className="text-5xl sm:text-6xl md:text-7xl font-bold leading-tight mb-6">
          <span className="gradient-text">SYNAPSE</span>
          <br />
          <span className="text-foreground text-3xl sm:text-4xl md:text-5xl font-medium">Crypto Intelligence Platform</span>
        </h1>

        <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
          AI-powered portfolio analysis, real-time market insights, and predictive forecasting — all in one unified dashboard.
        </p>

        <div className="flex items-center justify-center gap-4 flex-wrap">
          <Link
            href="/auth/register"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-blue-600 text-white font-semibold text-base hover:bg-blue-700 transition-all hover:shadow-lg hover:shadow-blue-600/25 hover:-translate-y-0.5"
          >
            Get Started Free <ChevronRight className="h-4 w-4" />
          </Link>
          <Link
            href="/auth/login"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl border border-border text-muted-foreground font-medium text-base hover:text-foreground hover:border-blue-500/40 transition-all"
          >
            Sign In
          </Link>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-16 max-w-2xl mx-auto">
          {STATS.map(s => (
            <div key={s.label} className="rounded-2xl border border-border/60 p-4" style={{ background: "hsl(222, 47%, 13%)" }}>
              <p className="text-2xl font-bold text-blue-400">{s.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-4 py-16">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">Everything you need to trade smarter</h2>
          <p className="text-muted-foreground text-lg max-w-xl mx-auto">Powered by local AI, live data, and institutional-grade analytics.</p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {FEATURES.map(f => (
            <div key={f.title} className={`rounded-2xl border p-6 transition-all hover:-translate-y-1 hover:shadow-xl ${f.bg}`}>
              <div className={`h-10 w-10 rounded-xl flex items-center justify-center mb-4 ${f.bg}`}>
                <f.icon className={`h-5 w-5 ${f.color}`} />
              </div>
              <h3 className="font-semibold text-sm mb-2">{f.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Security section */}
      <section className="max-w-6xl mx-auto px-4 py-8 pb-16">
        <div className="rounded-2xl border border-border/60 p-8 sm:p-12 flex flex-col sm:flex-row items-center gap-8" style={{ background: "hsl(222, 47%, 12%)" }}>
          <div className="h-16 w-16 rounded-2xl bg-green-500/15 border border-green-500/30 flex items-center justify-center flex-shrink-0">
            <ShieldCheck className="h-8 w-8 text-green-400" />
          </div>
          <div className="flex-1 text-center sm:text-left">
            <h3 className="text-2xl font-bold mb-2">Secure by design</h3>
            <p className="text-muted-foreground">Firebase authentication, 2FA email OTP, local LLM processing (your data stays on your device), and no exchange API keys stored.</p>
          </div>
          <Link
            href="/auth/register"
            className="flex-shrink-0 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors"
          >
            Get Started <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/60 py-8">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-blue-400" />
            <span className="font-bold gradient-text">SYNAPSE</span>
            <span className="text-muted-foreground text-sm">— Crypto Intelligence</span>
          </div>
          <p className="text-xs text-muted-foreground">Not financial advice. Trade responsibly.</p>
        </div>
      </footer>
    </div>
  )
}
