"use client"

import Link from "next/link"
import { useState, useEffect } from "react"
import {
  Zap,
  Activity,
  Brain,
  BarChart2,
  ShieldCheck,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react"

const CAPABILITIES = [
  {
    icon: Activity,
    title: "Dual Foundation Forecasting",
    desc: "Switch independently between Amazon Chronos-2 (~120M) and Chronos-3 (~25M) for zero-shot 24h quantile predictions and rolling-origin backtesting.",
  },
  {
    icon: BarChart2,
    title: "PELT Regime Detection",
    desc: "Pruned Exact Linear Time changepoint segmentation identifies structural bull, bear, and neutral shifts from historical hourly returns.",
  },
  {
    icon: Brain,
    title: "Grounded Gemini Intelligence",
    desc: "Centralized Gemini analysis interprets numerical Chronos quantiles and PELT regimes without altering or fabricating price targets.",
  },
  {
    icon: ShieldCheck,
    title: "Live Binance + Firebase Sync",
    desc: "WebSocket market telemetry paired with Firebase Auth, Email OTP 2FA, and Firestore portfolio, watchlist, and alert persistence.",
  },
]

function LiveBtcPill() {
  const [price, setPrice] = useState<number | null>(null)
  const [change, setChange] = useState(0)

  useEffect(() => {
    const ws = new WebSocket("wss://stream.binance.com:9443/ws/btcusdt@miniTicker")
    ws.onmessage = (ev) => {
      try {
        const d = JSON.parse(ev.data)
        const open = parseFloat(d.o)
        const close = parseFloat(d.c)
        setPrice(close)
        if (open > 0) setChange(((close - open) / open) * 100)
      } catch {
        // ignore
      }
    }
    return () => ws.close()
  }, [])

  if (!price) return <span className="font-mono text-muted-foreground">BTC connecting…</span>
  const isUp = change >= 0
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs tabular-nums">
      <span className="font-bold text-foreground">
        ${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </span>
      <span className={isUp ? "text-emerald-500 flex items-center" : "text-rose-500 flex items-center"}>
        {isUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
        {Math.abs(change).toFixed(2)}%
      </span>
    </span>
  )
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <nav className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
              <Zap className="h-4 w-4" />
            </div>
            <span className="font-bold text-lg tracking-tight">SYNAPSE</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
              2.0
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/auth/login"
              className="px-4 py-2 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              Sign In
            </Link>
            <Link href="/auth/register" className="btn-ink px-5 py-2 text-xs">
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      <section className="max-w-6xl mx-auto px-5 pt-20 pb-14 text-center space-y-8">
        <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-border bg-card text-xs">
          <span className="h-2 w-2 rounded-full bg-emerald-500 live-dot" />
          <span className="text-muted-foreground">BTC Spot:</span>
          <LiveBtcPill />
        </div>

        <div className="space-y-4 max-w-3xl mx-auto">
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.08]">
            Multimodal Crypto Forecasting &amp; Intelligence
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            SYNAPSE 2.0 unites Amazon Chronos-2 &amp; Chronos-3 foundation models, PELT structural regime detection, live Binance market streams, and grounded Gemini analysis in one clean workspace.
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link href="/auth/register" className="btn-ink px-7 py-3 text-sm inline-flex items-center gap-2">
            Launch Workspace <ChevronRight className="h-4 w-4" />
          </Link>
          <Link
            href="/auth/login"
            className="px-7 py-3 rounded-full border border-border bg-card text-sm font-semibold hover:bg-secondary transition-colors"
          >
            Sign In
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto pt-4 tabular-nums">
          {[
            { label: "Foundation Models", value: "Chronos 2 & 3" },
            { label: "Encoder Context", value: "168 Hours" },
            { label: "Forecast Horizon", value: "24 Hours" },
            { label: "Data Feed", value: "Binance WS" },
          ].map((stat) => (
            <div key={stat.label} className="surface-card p-4 text-left">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {stat.label}
              </p>
              <p className="text-base font-mono font-bold mt-1">{stat.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-5 py-12">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CAPABILITIES.map((cap) => (
            <div key={cap.title} className="surface-card p-6 space-y-3">
              <div className="h-10 w-10 rounded-full bg-secondary border border-border flex items-center justify-center">
                <cap.icon className="h-4 w-4 text-foreground" />
              </div>
              <h3 className="font-bold text-sm">{cap.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{cap.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-5 pb-16">
        <div className="surface-hero p-8 sm:p-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="text-[11px] font-mono uppercase tracking-widest opacity-70">
              Architecture &amp; Attribution
            </p>
            <h2 className="text-2xl font-bold">Transparent Models. Zero Fabricated Numbers.</h2>
            <p className="text-sm opacity-75 leading-relaxed">
              Numerical forecasts originate strictly from Amazon Chronos-2 and Chronos-3; Gemini provides interpretive context, never invented targets.
            </p>
          </div>
          <Link
            href="/auth/register"
            className="px-6 py-3 rounded-full bg-white text-black font-semibold text-sm hover:opacity-90 transition-opacity shrink-0"
          >
            Create Account
          </Link>
        </div>
      </section>

      <footer className="border-t border-border py-6">
        <div className="max-w-6xl mx-auto px-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">SYNAPSE 2.0</span>
          <span>Informational analytics only. Not financial advice.</span>
        </div>
      </footer>
    </div>
  )
}
