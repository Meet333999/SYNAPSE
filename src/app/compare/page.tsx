"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, ArrowDownRight, Plus, X, BarChart2, Brain, Loader2, TrendingUp, TrendingDown, Droplets } from "lucide-react"
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts"
import { compareCoinAnalysisAction, type CoinComparisonResult } from "@/app/actions"

const ALL_COINS = [
  "BTC", "ETH", "SOL", "BNB", "ADA", "XRP", "DOGE", "DOT", "AVAX", "MATIC", "LINK", "LTC"
]

const COIN_NAMES: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB",
  ADA: "Cardano", XRP: "XRP", DOGE: "Dogecoin", DOT: "Polkadot",
  AVAX: "Avalanche", MATIC: "Polygon", LINK: "Chainlink", LTC: "Litecoin",
}

const COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#ef4444", "#22c55e", "#06b6d4"]

interface CoinCompareData {
  symbol: string
  price: number
  change: number
  high: number
  low: number
  volume: number
}

function formatPrice(n: number) {
  if (n < 0.01) return "$" + n.toFixed(6)
  if (n < 1) return "$" + n.toFixed(4)
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const CompareTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) => {
  if (active && payload?.length) {
    return (
      <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xl text-xs">
        <p className="font-medium mb-1">{label}</p>
        {payload.map((p) => (
          <p key={p.name} style={{ color: p.color }}>{p.name}: {typeof p.value === "number" ? p.value.toFixed(2) : p.value}%</p>
        ))}
      </div>
    )
  }
  return null
}

// ── AI Analysis Panel ──────────────────────────────────────────────────────────
function AIAnalysisPanel({ data, onClose }: { data: CoinComparisonResult; onClose: () => void }) {
  // Extract symbol from "SYM — reason"
  const bestSym = data.best_coin?.split("—")[0].trim() || data.best_coin
  const worstSym = data.worst_coin?.split("—")[0].trim() || data.worst_coin

  return (
    <div className="rounded-2xl border border-blue-200 dark:border-blue-500/30 p-6 space-y-5 bg-blue-50 dark:bg-blue-500/10">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          <h3 className="font-semibold text-blue-800 dark:text-blue-300">AI Coin Comparison</h3>
          <span className="text-xs text-muted-foreground border border-border px-2 py-0.5 rounded-full bg-white dark:bg-transparent">Ollama · llama3.1:8b</span>
        </div>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary/80 transition-colors">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Summary */}
      <div className="rounded-xl bg-white dark:bg-secondary/30 border border-blue-100 dark:border-border/40 p-4 shadow-sm dark:shadow-none">
        <p className="text-xs font-semibold text-muted-foreground mb-2">Market Summary</p>
        <p className="text-sm text-foreground/90 leading-relaxed">{data.summary}</p>
      </div>

      {/* Best / Worst */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="rounded-xl bg-green-50 dark:bg-green-500/8 border border-green-200 dark:border-green-500/25 p-4 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="h-4 w-4 text-green-600 dark:text-green-400" />
            <p className="text-xs font-semibold text-green-700 dark:text-green-400">Best Coin</p>
            <span className="ml-auto px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-500/20 border border-green-300 dark:border-green-500/30 text-green-700 dark:text-green-400 text-xs font-bold">{bestSym}</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{data.best_coin}</p>
        </div>
        <div className="rounded-xl bg-red-50 dark:bg-red-500/8 border border-red-200 dark:border-red-500/25 p-4 shadow-sm dark:shadow-none">
          <div className="flex items-center gap-2 mb-2">
            <TrendingDown className="h-4 w-4 text-red-600 dark:text-red-400" />
            <p className="text-xs font-semibold text-red-700 dark:text-red-400">Weakest Coin</p>
            <span className="ml-auto px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-500/20 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 text-xs font-bold">{worstSym}</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{data.worst_coin}</p>
        </div>
      </div>

      {/* Volatility + Liquidity */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="rounded-xl bg-yellow-50 dark:bg-secondary/30 border border-yellow-200 dark:border-border/40 p-4 shadow-sm dark:shadow-none">
          <p className="text-xs font-semibold text-yellow-600 dark:text-yellow-400 mb-2 flex items-center gap-1.5">
            <BarChart2 className="h-3 w-3" /> Volatility
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">{data.volatility_comparison}</p>
        </div>
        <div className="rounded-xl bg-blue-50/50 dark:bg-secondary/30 border border-blue-200 dark:border-border/40 p-4 shadow-sm dark:shadow-none">
          <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 mb-2 flex items-center gap-1.5">
            <Droplets className="h-3 w-3" /> Liquidity
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">{data.liquidity_analysis}</p>
        </div>
      </div>

      {/* Recommendation */}
      <div className="rounded-xl bg-purple-50 dark:bg-purple-500/8 border border-purple-200 dark:border-purple-500/25 p-4 shadow-sm dark:shadow-none">
        <p className="text-xs font-semibold text-purple-700 dark:text-purple-400 mb-1">Recommendation</p>
        <p className="text-sm text-foreground/90 leading-relaxed">{data.recommendation}</p>
      </div>
    </div>
  )
}

export default function ComparePage() {
  const [selected, setSelected] = useState<string[]>(["BTC", "ETH", "SOL"])
  const [data, setData] = useState<Record<string, CoinCompareData>>({})
  const [aiAnalysis, setAiAnalysis] = useState<CoinComparisonResult | string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    const streams = ALL_COINS.map(c => `${c.toLowerCase()}usdt@ticker`).join("/")
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${streams}`)
    wsRef.current = ws
    ws.onmessage = (ev) => {
      const d = JSON.parse(ev.data)
      const sym = d.s.replace("USDT", "")
      setData(prev => ({
        ...prev,
        [sym]: {
          symbol: sym,
          price: parseFloat(d.c),
          change: parseFloat(d.P),
          high: parseFloat(d.h),
          low: parseFloat(d.l),
          volume: parseFloat(d.q) / 1e6,
        }
      }))
    }
    return () => ws.close()
  }, [])

  const addCoin = (c: string) => {
    if (selected.length >= 6 || selected.includes(c)) return
    setSelected(prev => [...prev, c])
  }

  const removeCoin = (c: string) => {
    if (selected.length <= 2) return
    setSelected(prev => prev.filter(s => s !== c))
  }

  const handleAIAnalysis = async () => {
    setAnalyzing(true)
    setAiAnalysis(null)
    const coins = selected.map(sym => ({
      symbol: sym,
      price: data[sym]?.price || 0,
      change: data[sym]?.change || 0,
      high: data[sym]?.high || 0,
      low: data[sym]?.low || 0,
      volume: data[sym]?.volume || 0,
    }))
    const result = await compareCoinAnalysisAction(coins)
    setAiAnalysis(result)
    setAnalyzing(false)
  }

  const available = ALL_COINS.filter(c => !selected.includes(c))

  const changeChart = selected.map((sym, i) => ({
    name: sym,
    "24h Change": data[sym]?.change || 0,
    fill: COLORS[i % COLORS.length],
  }))

  const volumeChart = selected.map((sym, i) => ({
    name: sym,
    "Volume ($M)": data[sym]?.volume || 0,
    fill: COLORS[i % COLORS.length],
  }))

  return (
    <div className="space-y-6">
      {/* Coin Picker */}
      <div className="rounded-2xl border border-border/60 p-5 bg-card">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-blue-400" />
            Select Coins to Compare
            <span className="text-xs text-muted-foreground font-normal">(2–6)</span>
          </h3>
          <button
            onClick={handleAIAnalysis}
            disabled={analyzing || selected.length < 2}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border border-transparent dark:border-blue-500/30 bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600/20 dark:text-blue-300 dark:hover:bg-blue-600/30 transition-colors disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Brain className="h-3.5 w-3.5" />}
            🤖 AI Analysis
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {selected.map((sym, i) => (
            <div key={sym} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border" style={{ borderColor: COLORS[i % COLORS.length] + "55", background: COLORS[i % COLORS.length] + "15", color: COLORS[i % COLORS.length] }}>
              <span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
              {sym}
              {selected.length > 2 && (
                <button onClick={() => removeCoin(sym)} className="hover:opacity-70"><X className="h-3 w-3" /></button>
              )}
            </div>
          ))}
          {selected.length < 6 && available.length > 0 && (
            <div className="relative group">
              <button className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-blue-500/40 transition-colors">
                <Plus className="h-3 w-3" /> Add
              </button>
              <div className="absolute top-full left-0 mt-1 z-20 hidden group-hover:block bg-card border border-border rounded-xl shadow-xl p-2 min-w-[120px]">
                {available.map(c => (
                  <button key={c} onClick={() => addCoin(c)} className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-secondary/80 transition-colors">
                    {c} — {COIN_NAMES[c]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AI Analysis Panel */}
      {analyzing && (
        <div className="rounded-2xl border border-blue-500/20 p-8 text-center bg-card">
          <Loader2 className="h-8 w-8 text-blue-400 animate-spin mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">Analyzing {selected.length} coins with Ollama LLM...</p>
          <p className="text-xs text-muted-foreground mt-1">This may take 10-30 seconds</p>
        </div>
      )}

      {!analyzing && aiAnalysis && (
        typeof aiAnalysis === "string" ? (
          <div className="rounded-2xl border border-red-500/20 p-4 bg-red-500/5">
            <p className="text-sm text-red-400">{aiAnalysis}</p>
          </div>
        ) : (
          <AIAnalysisPanel data={aiAnalysis} onClose={() => setAiAnalysis(null)} />
        )
      )}

      {/* Comparison Table */}
      <div className="rounded-2xl border border-border/60 overflow-hidden bg-card">
        <div className="p-5 border-b border-border/60">
          <h3 className="font-semibold text-sm">Side-by-Side Comparison</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border/40 text-xs text-muted-foreground">
                <th className="text-left px-5 py-3 font-medium">Metric</th>
                {selected.map((sym, i) => (
                  <th key={sym} className="text-center px-5 py-3 font-medium" style={{ color: COLORS[i % COLORS.length] }}>{sym}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: "Price", render: (d: CoinCompareData) => d?.price ? formatPrice(d.price) : "–" },
                {
                  label: "24h Change", render: (d: CoinCompareData) => {
                    if (!d) return "–"
                    const isUp = d.change >= 0
                    return <span className={`inline-flex items-center gap-0.5 font-semibold ${isUp ? "text-green-400" : "text-red-400"}`}>
                      {isUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                      {Math.abs(d.change).toFixed(2)}%
                    </span>
                  }
                },
                { label: "24h High", render: (d: CoinCompareData) => d?.high ? formatPrice(d.high) : "–" },
                { label: "24h Low", render: (d: CoinCompareData) => d?.low ? formatPrice(d.low) : "–" },
                { label: "Volume", render: (d: CoinCompareData) => d?.volume ? `$${d.volume.toFixed(1)}M` : "–" },
                { label: "Spread (H-L)", render: (d: CoinCompareData) => d?.high ? formatPrice(d.high - d.low) : "–" },
              ].map(row => (
                <tr key={row.label} className="border-b border-border/30">
                  <td className="px-5 py-3 text-sm text-muted-foreground">{row.label}</td>
                  {selected.map(sym => (
                    <td key={sym} className="px-5 py-3 text-sm text-center font-medium">{row.render(data[sym])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-border/60 p-5 bg-card">
          <h4 className="font-semibold text-sm mb-4">24h Price Change (%)</h4>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={changeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="hsl(217, 19%, 50%)" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(217, 19%, 50%)" />
                <Tooltip content={<CompareTooltip />} />
                <Bar dataKey="24h Change" radius={[6, 6, 0, 0]}>
                  {changeChart.map((entry, i) => (
                    <rect key={i} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-border/60 p-5 bg-card">
          <h4 className="font-semibold text-sm mb-4">24h Trading Volume ($M)</h4>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={volumeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="hsl(217, 19%, 50%)" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(217, 19%, 50%)" />
                <Tooltip content={<CompareTooltip />} />
                <Bar dataKey="Volume ($M)" radius={[6, 6, 0, 0]}>
                  {volumeChart.map((entry, i) => (
                    <rect key={i} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
