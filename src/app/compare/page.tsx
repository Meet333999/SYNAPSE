"use client"

import { useEffect, useState, useRef } from "react"
import {
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  X,
  BarChart2,
  Sparkles,
  Loader2,
  Activity,
} from "lucide-react"
import { AiAnalysisPanel } from "@/components/ai/AiAnalysisPanel"
import { CryptoPredictionCard } from "@/components/ai/CryptoPredictionCard"
import {
  BarChart,
  Bar,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import {
  compareCoinAnalysisAction,
  getForecastAction,
  type CoinComparisonResult,
  type ChronosForecastResponse,
} from "@/app/actions"
import { SUPPORTED_COIN_LIST, useMarketData } from "@/context/MarketDataContext"
import { useAuth } from "@/context/AuthContext"
import { cn } from "@/lib/utils"

const ALL_COINS = SUPPORTED_COIN_LIST.slice(0, 12).map((c) => c.ticker)
const COLORS = ["#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#f43f5e", "#06b6d4"]

function formatPrice(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "—"
  if (n < 0.01) return "$" + n.toFixed(6)
  if (n < 1) return "$" + n.toFixed(4)
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function ComparePage() {
  const { getTicker } = useMarketData()
  const { experienceLevel } = useAuth()
  const [selected, setSelected] = useState<string[]>(["BTC", "ETH", "SOL"])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [aiAnalysis, setAiAnalysis] = useState<CoinComparisonResult | string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)

  // Historical 7D indexed performance (100 = start of window)
  const [perfSeries, setPerfSeries] = useState<Array<Record<string, number | string>>>([])
  const [forecasts, setForecasts] = useState<Record<string, ChronosForecastResponse>>({})
  const [loadingForecasts, setLoadingForecasts] = useState(false)
  const forecastsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    async function loadPerf() {
      try {
        const seriesByCoin: Record<string, Array<{ t: string; pct: number }>> = {}
        await Promise.all(
          selected.map(async (sym) => {
            const res = await fetch(
              `https://api.binance.com/api/v3/klines?symbol=${sym}USDT&interval=4h&limit=42`,
              { cache: "no-store" }
            )
            const rows = (await res.json()) as Array<[number, string, string, string, string]>
            if (!rows.length) return
            const base = parseFloat(rows[0][4]) || 1
            seriesByCoin[sym] = rows.map((r) => ({
              t: new Date(Number(r[0])).toLocaleDateString([], { month: "short", day: "numeric" }),
              pct: Number((((parseFloat(r[4]) - base) / base) * 100).toFixed(2)),
            }))
          })
        )
        if (cancelled) return
        const firstCoin = selected.find((s) => seriesByCoin[s]?.length)
        if (!firstCoin) return
        const merged = seriesByCoin[firstCoin].map((pt, idx) => {
          const row: Record<string, number | string> = { time: pt.t }
          selected.forEach((sym) => {
            if (seriesByCoin[sym]?.[idx]) row[sym] = seriesByCoin[sym][idx].pct
          })
          return row
        })
        setPerfSeries(merged)
      } catch {
        if (!cancelled) setPerfSeries([])
      }
    }
    loadPerf()
    return () => {
      cancelled = true
    }
  }, [selected])

  const addCoin = (c: string) => {
    if (selected.length >= 6 || selected.includes(c)) return
    setSelected((prev) => [...prev, c])
    setPickerOpen(false)
  }

  const removeCoin = (c: string) => {
    if (selected.length <= 2) return
    setSelected((prev) => prev.filter((s) => s !== c))
  }

  const handleAIAnalysis = async () => {
    setAnalyzing(true)
    setAiAnalysis(null)
    const coins = selected.map((sym) => {
      const live = getTicker(sym)
      return {
        symbol: sym,
        price: live?.price ?? 0,
        change: live?.changePct ?? 0,
        high: live?.high ?? 0,
        low: live?.low ?? 0,
        volume: (live?.quoteVolume ?? 0) / 1e6,
      }
    })
    const result = await compareCoinAnalysisAction(coins, experienceLevel)
    setAiAnalysis(result)
    setAnalyzing(false)
  }

  const handleForecastCompare = async () => {
    setLoadingForecasts(true)
    const next: Record<string, ChronosForecastResponse> = {}
    for (const sym of selected) {
      const res = await getForecastAction(sym, "chronos-2", false, experienceLevel)
      if (res.ok) next[sym] = res.data
    }
    setForecasts(next)
    setLoadingForecasts(false)
    window.setTimeout(() => {
      forecastsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }, 80)
  }

  const available = ALL_COINS.filter((c) => !selected.includes(c))

  const changeChart = selected.map((sym, i) => ({
    name: sym,
    value: Number((getTicker(sym)?.changePct ?? 0).toFixed(2)),
    fill: COLORS[i % COLORS.length],
  }))

  const volumeChart = selected.map((sym, i) => ({
    name: sym,
    value: Number(((getTicker(sym)?.quoteVolume ?? 0) / 1e6).toFixed(1)),
    fill: COLORS[i % COLORS.length],
  }))

  return (
    <div className="space-y-6">
      {/* Picker Header */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-muted-foreground" />
              Compare Assets (2–6)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live Binance spreads, 7-day normalized returns, Chronos-2 targets &amp; Gemini synthesis
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleForecastCompare}
              disabled={loadingForecasts}
              className="h-9 px-3.5 rounded-full border border-border text-xs font-semibold hover:bg-secondary flex items-center gap-1.5 disabled:opacity-50"
            >
              {loadingForecasts ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
              Compare Chronos-2 Forecasts
            </button>
            <button
              onClick={handleAIAnalysis}
              disabled={analyzing || selected.length < 2}
              data-loading={analyzing}
              className="btn-gemini-glow h-9 px-4 text-xs disabled:opacity-50"
            >
              <span className="btn-gemini-glow-inner">
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Gemini Compare
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selected.map((sym, i) => (
            <div
              key={sym}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border"
              style={{
                borderColor: `${COLORS[i % COLORS.length]}55`,
                background: `${COLORS[i % COLORS.length]}15`,
                color: COLORS[i % COLORS.length],
              }}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
              {sym}
              {selected.length > 2 && (
                <button onClick={() => removeCoin(sym)} className="hover:opacity-70" aria-label={`Remove ${sym}`}>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}

          {selected.length < 6 && available.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setPickerOpen((o) => !o)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs border border-dashed border-border text-muted-foreground hover:text-foreground"
              >
                <Plus className="h-3 w-3" /> Add Coin
              </button>
              {pickerOpen && (
                <div className="absolute left-0 top-full mt-1.5 z-30 w-44 rounded-2xl border border-border bg-popover p-1.5 shadow-xl">
                  {available.map((c) => (
                    <button
                      key={c}
                      onClick={() => addCoin(c)}
                      className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-medium hover:bg-secondary transition-colors"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Gemini Output */}
      {aiAnalysis && (
        typeof aiAnalysis === "string" ? (
          <AiAnalysisPanel
            title="Gemini Comparison Brief"
            audienceLevel={experienceLevel}
            error={aiAnalysis}
            onClose={() => setAiAnalysis(null)}
          />
        ) : (
          <AiAnalysisPanel
            title="Gemini Comparison Brief"
            subtitle={`Cross-asset relative analysis (${selected.join(" vs ")})`}
            audienceLevel={experienceLevel}
            summary={aiAnalysis.summary}
            sections={[
              { title: "Strongest Positioning", text: aiAnalysis.best_coin, tone: "positive" },
              { title: "Weakest Positioning", text: aiAnalysis.worst_coin, tone: "negative" },
              { title: "Volatility Spread", text: aiAnalysis.volatility_comparison, tone: "warning" },
              { title: "Liquidity Depth", text: aiAnalysis.liquidity_analysis, tone: "neutral" },
              { title: "Strategic Takeaway", text: aiAnalysis.recommendation, tone: "neutral" },
            ]}
            onClose={() => setAiAnalysis(null)}
          />
        )
      )}

      {/* Side-by-Side Table */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <h3 className="font-semibold text-sm">Side-by-Side Market Metrics</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="text-left px-5 py-3 font-medium">Metric</th>
                {selected.map((sym, i) => (
                  <th key={sym} className="text-center px-5 py-3 font-mono font-bold" style={{ color: COLORS[i % COLORS.length] }}>
                    {sym}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 tabular-nums font-mono text-xs">
              <tr>
                <td className="px-5 py-3 font-sans text-muted-foreground">Spot Price</td>
                {selected.map((sym) => (
                  <td key={sym} className="px-5 py-3 text-center font-semibold">
                    {formatPrice(getTicker(sym)?.price ?? 0)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-5 py-3 font-sans text-muted-foreground">24h Change</td>
                {selected.map((sym) => {
                  const ch = getTicker(sym)?.changePct ?? 0
                  const up = ch >= 0
                  return (
                    <td key={sym} className={cn("px-5 py-3 text-center font-semibold", up ? "text-emerald-500" : "text-rose-500")}>
                      <span className="inline-flex items-center gap-0.5">
                        {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                        {Math.abs(ch).toFixed(2)}%
                      </span>
                    </td>
                  )
                })}
              </tr>
              <tr>
                <td className="px-5 py-3 font-sans text-muted-foreground">24h Spread (H − L)</td>
                {selected.map((sym) => {
                  const t = getTicker(sym)
                  return (
                    <td key={sym} className="px-5 py-3 text-center">
                      {t ? formatPrice(t.high - t.low) : "—"}
                    </td>
                  )
                })}
              </tr>
              <tr>
                <td className="px-5 py-3 font-sans text-muted-foreground">24h Volume</td>
                {selected.map((sym) => {
                  const v = (getTicker(sym)?.quoteVolume ?? 0) / 1e6
                  return (
                    <td key={sym} className="px-5 py-3 text-center">
                      {v > 0 ? `$${v.toFixed(1)}M` : "—"}
                    </td>
                  )
                })}
              </tr>
              {Object.keys(forecasts).length > 0 && (
                <>
                  <tr>
                    <td className="px-5 py-3 font-sans text-muted-foreground">Chronos-2 24h Target</td>
                    {selected.map((sym) => {
                      const f = forecasts[sym]
                      return (
                        <td key={sym} className="px-5 py-3 text-center font-semibold">
                          {f ? `${formatPrice(f.targetPrice)} (${f.expectedChangePct >= 0 ? "+" : ""}${f.expectedChangePct.toFixed(2)}%)` : "—"}
                        </td>
                      )
                    })}
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-sans text-muted-foreground">PELT Regime</td>
                    {selected.map((sym) => {
                      const f = forecasts[sym]
                      return (
                        <td key={sym} className="px-5 py-3 text-center uppercase font-semibold">
                          {f ? f.regime.regime : "—"}
                        </td>
                      )
                    })}
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Side-by-Side Chronos Prediction Cards */}
      {Object.keys(forecasts).length > 0 && (
        <div ref={forecastsRef} className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="type-section-title">Chronos-2 Side-by-Side Outlooks</h3>
            <span className="type-meta">168h context → 24h quantile projections</span>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {selected.map((sym) => {
              const f = forecasts[sym]
              if (!f) return null
              return (
                <CryptoPredictionCard
                  key={sym}
                  symbol={sym}
                  modelLabel={f.modelMetadata?.displayName || "Chronos-2"}
                  currentPrice={f.currentPrice}
                  targetPrice={f.targetPrice}
                  expectedChangePct={f.expectedChangePct}
                  direction={f.direction}
                  confidencePct={Math.round(f.confidence * 100)}
                  quantiles={f.quantiles}
                  regime={f.regime}
                  interpretation={f.geminiInterpretation}
                  geminiAvailable={f.geminiAvailable}
                  geminiError={f.geminiError}
                  stale={f.stale}
                  fromCache={f.metrics?.cached}
                  generatedAt={f.generatedAt}
                  compact
                  focused
                />
              )
            })}
          </div>
        </div>
      )}

      {/* 7-Day Normalized Return Curve */}
      {perfSeries.length > 0 && (
        <div className="surface-card p-5">
          <div className="mb-4">
            <h4 className="font-semibold text-sm">7-Day Historical Return Comparison (%)</h4>
            <p className="text-xs text-muted-foreground">Indexed to 0% at start of 7-day Binance window</p>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={perfSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="time" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={30} />
                <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} />
                <Tooltip />
                {selected.map((sym, i) => (
                  <Line
                    key={sym}
                    type="monotone"
                    dataKey={sym}
                    stroke={COLORS[i % COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 24h Change & Volume Bar Charts */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="surface-card p-5">
          <h4 className="font-semibold text-sm mb-4">24h Price Change (%)</h4>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={changeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="value" name="24h Change %" radius={[8, 8, 0, 0]}>
                  {changeChart.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5">
          <h4 className="font-semibold text-sm mb-4">24h Trading Volume ($M)</h4>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={volumeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="value" name="Volume ($M)" radius={[8, 8, 0, 0]}>
                  {volumeChart.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} />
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
