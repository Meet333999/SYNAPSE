"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  ArrowDownRight,
  BarChart2,
  Briefcase,
  Star,
  Plus,
  X,
  Loader2,
  ChevronRight,
  Sparkles,
} from "lucide-react"
import { AiAnalysisPanel } from "@/components/ai/AiAnalysisPanel"
import { CryptoPredictionCard } from "@/components/ai/CryptoPredictionCard"
import { ContentListSkeleton } from "@/components/skeletons"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  where,
  getDocs,
  serverTimestamp,
} from "firebase/firestore"
import { db } from "@/lib/firebase"
import { useAuth } from "@/context/AuthContext"
import { SUPPORTED_COIN_LIST, useMarketData } from "@/context/MarketDataContext"
import {
  analyzePortfolioAction,
  explainForecastWithGeminiAction,
  getForecastAction,
  type ChronosForecastResponse,
} from "@/app/actions"
import { Sparkline } from "@/components/sparkline"
import { FearGreedIndex } from "@/components/fear-greed"
import { PriceAlerts } from "@/components/price-alerts"
import { cn } from "@/lib/utils"

const TIME_FILTERS = ["1D", "7D", "1M", "3M", "1Y"] as const
const CORE_COINS = SUPPORTED_COIN_LIST.slice(0, 8)

type ChartPoint = { time: string; price: number; ts: number }

interface PortfolioHolding {
  id: string
  symbol: string
  quantity: number
  buyPrice: number
  currentPrice: number
}

function chartConfig(filter: string): { interval: string; limit: number } {
  if (filter === "7D") return { interval: "4h", limit: 42 }
  if (filter === "1M") return { interval: "1d", limit: 30 }
  if (filter === "3M") return { interval: "1d", limit: 90 }
  if (filter === "1Y") return { interval: "1w", limit: 52 }
  return { interval: "30m", limit: 48 }
}

function formatChartLabel(ts: number, filter: string): string {
  const d = new Date(ts)
  if (filter === "1D") return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  if (filter === "7D") return d.toLocaleDateString([], { weekday: "short", day: "numeric" })
  return d.toLocaleDateString([], { month: "short", day: "numeric" })
}

function fmtPrice(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "—"
  if (n < 1) return "$" + n.toFixed(4)
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtCompactUsd(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "—"
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B"
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M"
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 })
}

const ChartTooltip = ({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ value: number; payload: ChartPoint }>
}) => {
  if (active && payload?.[0]) {
    return (
      <div className="rounded-xl border border-border bg-popover px-3 py-2 shadow-xl text-xs tabular-nums">
        <p className="text-muted-foreground font-mono text-[10px]">{payload[0].payload.time}</p>
        <p className="font-mono font-bold text-foreground mt-0.5">{fmtPrice(payload[0].value)}</p>
      </div>
    )
  }
  return null
}

export default function DashboardPage() {
  const { user, experienceLevel } = useAuth()
  const { tickers, connected } = useMarketData()

  const [selected, setSelected] = useState("BTCUSDT")
  const [timeFilter, setTimeFilter] = useState<string>("1D")
  const [chartData, setChartData] = useState<ChartPoint[]>([])
  const [chartLoading, setChartLoading] = useState(false)

  // Watchlist state
  const [watchlist, setWatchlist] = useState<string[]>([])
  const [watchlistLoading, setWatchlistLoading] = useState(true)
  const [showAddWatchlist, setShowAddWatchlist] = useState(false)
  const [watchlistAnalysis, setWatchlistAnalysis] = useState("")
  const [analyzingWatchlist, setAnalyzingWatchlist] = useState(false)

  // Portfolio summary state
  const [holdings, setHoldings] = useState<PortfolioHolding[]>([])

  const [forecastSummary, setForecastSummary] = useState<ChronosForecastResponse | null>(null)
  const [forecastLoading, setForecastLoading] = useState(false)
  const [forecastError, setForecastError] = useState<string | null>(null)
  const [explainingForecast, setExplainingForecast] = useState(false)
  const forecastCacheRef = useRef<Record<string, ChronosForecastResponse>>({})

  useEffect(() => {
    if (!user) return
    const unsubWatch = onSnapshot(collection(db, "users", user.uid, "watchlist"), (snap) => {
      setWatchlist(snap.docs.map((d) => d.data().symbol as string))
      setWatchlistLoading(false)
    })
    const unsubPort = onSnapshot(collection(db, "users", user.uid, "portfolio"), (snap) => {
      setHoldings(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PortfolioHolding)))
    })
    return () => {
      unsubWatch()
      unsubPort()
    }
  }, [user])

  // Load klines for selected coin + timeframe
  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      setChartLoading(true)
      try {
        const { interval, limit } = chartConfig(timeFilter)
        const res = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${selected}&interval=${interval}&limit=${limit}`,
          { cache: "no-store" }
        )
        if (!res.ok) throw new Error("Kline fetch failed")
        const rows = (await res.json()) as Array<[number, string, string, string, string]>
        if (!cancelled) {
          setChartData(
            rows.map((r) => ({
              ts: Number(r[0]),
              time: formatChartLabel(Number(r[0]), timeFilter),
              price: parseFloat(r[4]),
            }))
          )
        }
      } catch {
        if (!cancelled) setChartData([])
      } finally {
        if (!cancelled) setChartLoading(false)
      }
    }
    loadHistory()
    return () => {
      cancelled = true
    }
  }, [selected, timeFilter])

  // Only display session-cached forecast on coin switch; never auto-run model or Gemini without user click
  useEffect(() => {
    const hit = forecastCacheRef.current[selected] ?? null
    queueMicrotask(() => {
      setForecastSummary(hit)
      setForecastError(null)
    })
  }, [selected])

  const runSelectedForecast = async () => {
    setForecastLoading(true)
    setForecastError(null)
    const res = await getForecastAction(selected, "chronos-2", false, experienceLevel, false)
    if (res.ok) {
      forecastCacheRef.current[selected] = res.data
      setForecastSummary(res.data)
    } else {
      setForecastError(res.error)
    }
    setForecastLoading(false)
  }

  const explainSelectedForecast = async () => {
    if (!forecastSummary || explainingForecast) return
    setExplainingForecast(true)
    const interp = await explainForecastWithGeminiAction(forecastSummary, experienceLevel)
    const updated: ChronosForecastResponse = {
      ...forecastSummary,
      geminiInterpretation: interp.text,
      geminiAvailable: interp.available,
      geminiError: interp.error,
    }
    forecastCacheRef.current[selected] = updated
    setForecastSummary(updated)
    setExplainingForecast(false)
  }

  const addToWatchlist = async (symbol: string) => {
    if (!user || watchlist.includes(symbol)) return
    await addDoc(collection(db, "users", user.uid, "watchlist"), {
      symbol,
      createdAt: serverTimestamp(),
    })
  }

  const removeFromWatchlist = async (symbol: string) => {
    if (!user) return
    const q = query(collection(db, "users", user.uid, "watchlist"), where("symbol", "==", symbol))
    const snap = await getDocs(q)
    snap.docs.forEach((d) => deleteDoc(doc(db, "users", user.uid, "watchlist", d.id)))
  }

  const analyzeWatchlist = async () => {
    if (watchlist.length === 0) return
    setAnalyzingWatchlist(true)
    const data = watchlist.map((sym) => {
      const c = tickers[sym]
      return c
        ? {
            symbol: sym,
            name: c.name,
            price: c.price,
            change24h: c.changePct.toFixed(2) + "%",
            high: c.high,
            low: c.low,
          }
        : { symbol: sym }
    })
    const result = await analyzePortfolioAction(
      {
        type: "watchlist_analysis",
        coins: data,
      },
      experienceLevel
    )
    setWatchlistAnalysis(result)
    setAnalyzingWatchlist(false)
  }

  // Real computed market metrics from tracked live Binance universe
  const allLive = Object.values(tickers)
  const btc = tickers["BTCUSDT"]
  const eth = tickers["ETHUSDT"]
  const trackedVolume24h = allLive.reduce((s, t) => s + (t.quoteVolume || 0), 0)
  const gainersCount = allLive.filter((t) => t.changePct >= 0).length
  const avgChange =
    allLive.length > 0
      ? allLive.reduce((s, t) => s + t.changePct, 0) / allLive.length
      : 0

  // Real computed portfolio metrics
  const portfolioValue = holdings.reduce((s, h) => {
    const live = tickers[`${h.symbol.toUpperCase()}USDT`]?.price ?? h.currentPrice ?? h.buyPrice
    return s + h.quantity * live
  }, 0)
  const portfolioCost = holdings.reduce((s, h) => s + h.quantity * h.buyPrice, 0)
  const portfolioPnl = portfolioValue - portfolioCost
  const portfolioPnlPct = portfolioCost > 0 ? (portfolioPnl / portfolioCost) * 100 : 0

  const selectedTicker = tickers[selected]
  const periodHigh = useMemo(
    () => (chartData.length > 0 ? Math.max(...chartData.map((p) => p.price)) : selectedTicker?.high ?? 0),
    [chartData, selectedTicker?.high]
  )
  const periodLow = useMemo(
    () => (chartData.length > 0 ? Math.min(...chartData.map((p) => p.price)) : selectedTicker?.low ?? 0),
    [chartData, selectedTicker?.low]
  )

  const availableToAdd = SUPPORTED_COIN_LIST.filter((c) => !watchlist.includes(c.symbol))

  return (
    <div className="space-y-6">
      {/* Top 4-Card KPI Strip (Real Computed Data Only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 stagger-in">
        {/* Card 1: Inverted Hero Contrast Card — Portfolio Overview */}
        <Link href="/portfolio" className="surface-hero p-5 flex flex-col justify-between hover:opacity-95 transition-opacity">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70">
              Portfolio Value
            </span>
            <Briefcase className="h-4 w-4 opacity-70" />
          </div>
          <div className="mt-3 tabular-nums">
            <p className="text-2xl font-mono font-bold">
              {holdings.length > 0 ? fmtPrice(portfolioValue) : "$0.00"}
            </p>
            <p className="text-xs font-mono mt-1 opacity-80">
              {holdings.length > 0 ? (
                <span className={portfolioPnl >= 0 ? "text-emerald-400" : "text-rose-400"}>
                  {portfolioPnl >= 0 ? "+" : ""}
                  {portfolioPnlPct.toFixed(2)}% ({holdings.length} assets)
                </span>
              ) : (
                "Add holdings in Portfolio →"
              )}
            </p>
          </div>
        </Link>

        {/* Card 2: Bitcoin Live Summary */}
        <div className="surface-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Bitcoin (BTC)
            </span>
            <span className="text-xs font-mono font-bold">₿</span>
          </div>
          <div className="mt-3 tabular-nums">
            <p className="text-2xl font-mono font-bold text-foreground">
              {btc ? fmtPrice(btc.price) : "—"}
            </p>
            {btc ? (
              <p
                className={cn(
                  "text-xs font-mono mt-1 flex items-center gap-1",
                  btc.changePct >= 0 ? "text-emerald-500" : "text-rose-500"
                )}
              >
                {btc.changePct >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                {Math.abs(btc.changePct).toFixed(2)}% (24h)
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mt-1">Waiting for stream…</p>
            )}
          </div>
        </div>

        {/* Card 3: Ethereum Live Summary */}
        <div className="surface-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Ethereum (ETH)
            </span>
            <span className="text-xs font-mono font-bold">Ξ</span>
          </div>
          <div className="mt-3 tabular-nums">
            <p className="text-2xl font-mono font-bold text-foreground">
              {eth ? fmtPrice(eth.price) : "—"}
            </p>
            {eth ? (
              <p
                className={cn(
                  "text-xs font-mono mt-1 flex items-center gap-1",
                  eth.changePct >= 0 ? "text-emerald-500" : "text-rose-500"
                )}
              >
                {eth.changePct >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                {Math.abs(eth.changePct).toFixed(2)}% (24h)
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mt-1">Waiting for stream…</p>
            )}
          </div>
        </div>

        {/* Card 4: Tracked Spot Volume & Breadth */}
        <div className="surface-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Tracked Spot Volume
            </span>
            <BarChart2 className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-3 tabular-nums">
            <p className="text-2xl font-mono font-bold text-foreground">
              {fmtCompactUsd(trackedVolume24h)}
            </p>
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              {gainersCount}/{allLive.length || 15} up · avg {avgChange >= 0 ? "+" : ""}
              {avgChange.toFixed(2)}%
            </p>
          </div>
        </div>
      </div>

      {/* Top 8 Cryptocurrencies Grid (Above Chart) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold">Core Spot Markets</h2>
            <span
              className={cn(
                "text-[11px] font-mono px-2 py-0.5 rounded-full border",
                connected
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-500"
                  : "border-amber-500/25 bg-amber-500/10 text-amber-500"
              )}
            >
              {connected ? "Live" : "Cached"}
            </span>
          </div>
          <Link href="/markets" className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors">
            Explore all pairs →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3 stagger-in">
          {CORE_COINS.map((c) => {
            const live = tickers[c.symbol]
            const isUp = (live?.changePct ?? 0) >= 0
            const isSelected = selected === c.symbol
            const isWatched = watchlist.includes(c.symbol)

            return (
              <div key={c.symbol} className="relative group">
                <button
                  onClick={() => setSelected(c.symbol)}
                  className={cn(
                    "w-full surface-card surface-card-interactive p-3.5 text-left cursor-pointer",
                    isSelected && "ring-2 ring-primary border-primary shadow-md"
                  )}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold">{c.ticker}</span>
                    <span
                      className={cn(
                        "text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full",
                        isUp
                          ? "bg-emerald-500/10 text-emerald-500"
                          : "bg-rose-500/10 text-rose-500"
                      )}
                    >
                      {live ? `${isUp ? "+" : ""}${live.changePct.toFixed(2)}%` : "—"}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">{c.name}</p>
                  <p className="text-sm font-mono font-bold tabular-nums mt-0.5">
                    {live ? fmtPrice(live.price) : <span className="skeleton inline-block h-4 w-16 rounded align-middle" />}
                  </p>
                  <div className="mt-2">
                    <Sparkline
                      data={live?.history?.length ? live.history : []}
                      color={isUp ? "#10b981" : "#f43f5e"}
                    />
                  </div>
                </button>
                <button
                  onClick={() => (isWatched ? removeFromWatchlist(c.symbol) : addToWatchlist(c.symbol))}
                  title={isWatched ? "Remove from watchlist" : "Add to watchlist"}
                  className={cn(
                    "absolute bottom-2 right-2 p-1 rounded-md transition-opacity",
                    isWatched
                      ? "text-amber-500 opacity-100"
                      : "text-muted-foreground hover:text-amber-500 opacity-0 group-hover:opacity-100"
                  )}
                >
                  <Star className={cn("h-3.5 w-3.5", isWatched && "fill-amber-500")} />
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Bento Row: Main Interactive Chart (8 cols) + Chronos/Regime Summary (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 surface-card overflow-hidden relative">
          {chartLoading && (
            <div className="absolute top-0 left-0 right-0 h-0.5 overflow-hidden bg-secondary z-10">
              <div className="h-full w-1/3 bg-primary animate-loading-bar" />
            </div>
          )}
          <div className="flex flex-wrap items-start justify-between gap-3 px-6 py-5 border-b border-border">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xl font-bold">{selectedTicker?.icon || "◎"}</span>
                <h2 className="text-lg font-bold text-foreground">
                  {selectedTicker?.name || selected.replace("USDT", "")}
                </h2>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                  {selected}
                </span>
                {selectedTicker && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 text-xs font-mono font-semibold",
                      selectedTicker.changePct >= 0 ? "text-emerald-500" : "text-rose-500"
                    )}
                  >
                    {selectedTicker.changePct >= 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5" />
                    )}
                    {Math.abs(selectedTicker.changePct).toFixed(2)}%
                  </span>
                )}
              </div>
              <p className="text-2xl font-mono font-bold tabular-nums mt-1">
                {selectedTicker ? fmtPrice(selectedTicker.price) : "—"}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-secondary border border-border">
              {TIME_FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setTimeFilter(f)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-colors",
                    timeFilter === f
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 h-[300px]">
            {chartLoading ? (
              <div aria-busy="true" aria-label="Loading market chart" className="h-full flex flex-col justify-between py-2 space-y-3">
                <div aria-hidden="true" className="skeleton skeleton--text w-40" />
                <div aria-hidden="true" className="skeleton skeleton--image flex-1 !aspect-auto rounded-2xl" />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashGreen" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashRed" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="time"
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={32}
                  />
                  <YAxis
                    domain={["auto", "auto"]}
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={62}
                    tickFormatter={(val: number) =>
                      val >= 1000 ? `$${(val / 1000).toFixed(1)}k` : `$${val}`
                    }
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="price"
                    stroke={(selectedTicker?.changePct ?? 0) >= 0 ? "#10b981" : "#f43f5e"}
                    strokeWidth={2}
                    fill={(selectedTicker?.changePct ?? 0) >= 0 ? "url(#dashGreen)" : "url(#dashRed)"}
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="px-6 py-3.5 border-t border-border bg-secondary/35 grid grid-cols-3 gap-4 text-xs tabular-nums">
            <div>
              <p className="text-muted-foreground">Period High</p>
              <p className="font-mono font-semibold text-emerald-500 mt-0.5">{fmtPrice(periodHigh)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Period Low</p>
              <p className="font-mono font-semibold text-rose-500 mt-0.5">{fmtPrice(periodLow)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">24h Quote Vol</p>
              <p className="font-mono font-semibold text-foreground mt-0.5">
                {selectedTicker ? fmtCompactUsd(selectedTicker.quoteVolume) : "—"}
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Chronos-2 + PELT Regime Snapshot */}
        <div className="lg:col-span-4 flex flex-col justify-between space-y-3">
          {forecastLoading ? (
            <div aria-busy="true" aria-label="Loading forecast summary" className="surface-card p-5 space-y-3.5">
              <div aria-hidden="true" className="skeleton skeleton--text w-36" />
              <div aria-hidden="true" className="skeleton h-20 w-full rounded-xl" />
              <div aria-hidden="true" className="skeleton skeleton--text w-[80%]" />
              <div aria-hidden="true" className="skeleton skeleton--text-sm w-[55%]" />
            </div>
          ) : forecastSummary ? (
            <CryptoPredictionCard
              symbol={selected.replace("USDT", "")}
              modelLabel={forecastSummary.modelMetadata?.displayName || "Chronos-2"}
              currentPrice={forecastSummary.currentPrice}
              targetPrice={forecastSummary.targetPrice}
              expectedChangePct={forecastSummary.expectedChangePct}
              direction={forecastSummary.direction}
              confidencePct={Math.round(forecastSummary.confidence * 100)}
              quantiles={forecastSummary.quantiles}
              regime={forecastSummary.regime}
              interpretation={forecastSummary.geminiInterpretation}
              geminiAvailable={forecastSummary.geminiAvailable}
              geminiError={forecastSummary.geminiError}
              stale={forecastSummary.stale}
              fromCache={forecastSummary.metrics?.cached}
              generatedAt={forecastSummary.generatedAt}
              compact
              onExplainGemini={explainSelectedForecast}
              explainingGemini={explainingForecast}
            />
          ) : (
            <div className="surface-card p-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="type-card-label text-muted-foreground">Chronos-2 &amp; PELT</p>
                  <span className="text-xs font-data text-muted-foreground">On-Demand</span>
                </div>
                <p className="type-card-title text-foreground">
                  24h Forecast for {selected.replace("USDT", "")}
                </p>
                <p className="type-body-sm text-muted-foreground">
                  {forecastError ||
                    "Click below to run Amazon Chronos-2 quantile prediction & PELT regime analysis when needed."}
                </p>
              </div>
              <button
                type="button"
                onClick={runSelectedForecast}
                disabled={forecastLoading}
                data-loading={forecastLoading}
                className="btn-gemini-glow w-full h-10 px-4 text-xs"
              >
                <span className="btn-gemini-glow-inner">
                  <Sparkles className="h-3.5 w-3.5" />
                  Run 24h Chronos-2 Forecast
                </span>
              </button>
            </div>
          )}

          <Link
            href="/forecast"
            className="btn-ink w-full py-2.5 text-xs flex items-center justify-center gap-2"
          >
            <ChevronRight className="h-3.5 w-3.5" />
            Open Forecasting Studio (Chronos-2 vs 3)
          </Link>
        </div>
      </div>

      {/* Watchlist + Fear & Greed + Price Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Watchlist Overview */}
        <div className="lg:col-span-7 surface-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-border">
            <div>
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                My Watchlist
                <span className="text-xs font-mono text-muted-foreground font-normal">
                  ({watchlist.length})
                </span>
              </h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Synced to Firestore · Gemini insights
              </p>
            </div>
            <div className="flex items-center gap-2">
              {watchlist.length > 0 && (
                <button
                  onClick={analyzeWatchlist}
                  disabled={analyzingWatchlist}
                  data-loading={analyzingWatchlist}
                  className="btn-gemini-glow h-8 px-3.5 text-xs disabled:opacity-50"
                >
                  <span className="btn-gemini-glow-inner">
                    {analyzingWatchlist ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Gemini Analyze
                  </span>
                </button>
              )}
              <button
                onClick={() => setShowAddWatchlist((s) => !s)}
                className="btn-ink flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </div>

          {showAddWatchlist && (
            <div className="px-5 py-3 border-b border-border bg-secondary/40">
              <div className="flex flex-wrap gap-2">
                {availableToAdd.map((c) => (
                  <button
                    key={c.symbol}
                    onClick={() => addToWatchlist(c.symbol)}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs border border-border bg-card hover:border-foreground/40 transition-colors"
                  >
                    <span>{c.icon}</span>
                    <span>{c.ticker}</span>
                    <Plus className="h-3 w-3" />
                  </button>
                ))}
                {availableToAdd.length === 0 && (
                  <p className="text-xs text-muted-foreground">All tracked coins are in your watchlist.</p>
                )}
              </div>
            </div>
          )}

          {watchlistLoading ? (
            <div className="px-5 py-2">
              <ContentListSkeleton rows={4} />
            </div>
          ) : watchlist.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground px-4">
              Your watchlist is empty. Star any coin above or click Add to track it here.
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {watchlist.map((sym) => {
                const live = tickers[sym]
                const isUp = (live?.changePct ?? 0) >= 0
                return (
                  <div
                    key={sym}
                    className="flex items-center justify-between px-5 py-3 hover:bg-secondary/40 transition-colors group"
                  >
                    <button
                      onClick={() => setSelected(sym)}
                      className="flex items-center gap-3 text-left flex-1 min-w-0"
                    >
                      <span className="h-8 w-8 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-bold shrink-0">
                        {live?.icon || sym[0]}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{sym.replace("USDT", "")}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{live?.name || sym}</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-4 tabular-nums">
                      <div className="text-right">
                        <p className="text-sm font-mono font-semibold">
                          {live ? fmtPrice(live.price) : "—"}
                        </p>
                        {live && (
                          <p
                            className={cn(
                              "text-[11px] font-mono",
                              isUp ? "text-emerald-500" : "text-rose-500"
                            )}
                          >
                            {isUp ? "+" : ""}
                            {live.changePct.toFixed(2)}%
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => removeFromWatchlist(sym)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity"
                        aria-label="Remove from watchlist"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {watchlistAnalysis && (
            <div className="p-4">
              <AiAnalysisPanel
                title="Gemini Watchlist Insight"
                subtitle="Cross-asset market & volatility synthesis for your starred symbols"
                badge={`${watchlist.length} Tracked`}
                audienceLevel={experienceLevel}
                markdown={watchlistAnalysis}
                onClose={() => setWatchlistAnalysis("")}
              />
            </div>
          )}
        </div>

        {/* Sentiment + Alerts Stack */}
        <div className="lg:col-span-5 space-y-5">
          <FearGreedIndex />
          <PriceAlerts />
        </div>
      </div>
    </div>
  )
}
