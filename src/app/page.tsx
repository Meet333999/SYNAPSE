"use client"

import { useState, useEffect, useRef, useCallback, useMemo } from "react"
import {
  ArrowUpRight, ArrowDownRight, RefreshCw, BarChart2, Activity,
  DollarSign, TrendingUp, Wifi, Star, Loader2, Brain, X, Plus
} from "lucide-react"
import { Sparkline } from "@/components/sparkline"
import { FearGreedIndex } from "@/components/fear-greed"
import { PriceAlerts } from "@/components/price-alerts"
import { useAuth } from "@/context/AuthContext"
import { db } from "@/lib/firebase"
import {
  collection, addDoc, deleteDoc, doc, onSnapshot, query,
  where, getDocs, serverTimestamp,
} from "firebase/firestore"
import { analyzePortfolioAction } from "@/app/actions"
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts"

interface CoinData {
  symbol: string
  name: string
  icon: string
  price: number
  change: number
  high: number
  low: number
  volume: string
  history: number[]
}

const COINS: { symbol: string; name: string; icon: string }[] = [
  { symbol: "BTCUSDT", name: "Bitcoin", icon: "₿" },
  { symbol: "ETHUSDT", name: "Ethereum", icon: "Ξ" },
  { symbol: "SOLUSDT", name: "Solana", icon: "◎" },
  { symbol: "BNBUSDT", name: "BNB", icon: "B" },
  { symbol: "ADAUSDT", name: "Cardano", icon: "₳" },
  { symbol: "XRPUSDT", name: "XRP", icon: "✕" },
]

const ALL_WATCHLIST_COINS: Record<string, { name: string; icon: string }> = {
  BTCUSDT: { name: "Bitcoin", icon: "₿" },
  ETHUSDT: { name: "Ethereum", icon: "Ξ" },
  SOLUSDT: { name: "Solana", icon: "◎" },
  BNBUSDT: { name: "BNB", icon: "B" },
  ADAUSDT: { name: "Cardano", icon: "₳" },
  XRPUSDT: { name: "XRP", icon: "✕" },
  DOGEUSDT: { name: "Dogecoin", icon: "Ð" },
  DOTUSDT: { name: "Polkadot", icon: "●" },
  AVAXUSDT: { name: "Avalanche", icon: "▲" },
  MATICUSDT: { name: "Polygon", icon: "⬡" },
  LINKUSDT: { name: "Chainlink", icon: "⬡" },
  LTCUSDT: { name: "Litecoin", icon: "Ł" },
  UNIUSDT: { name: "Uniswap", icon: "🦄" },
  AAVEUSDT: { name: "Aave", icon: "Ⓐ" },
  ATOMUSDT: { name: "Cosmos", icon: "⚛" },
}

const TIME_FILTERS = ["1D", "7D", "1M", "3M", "1Y"]

type ChartPoint = { time: string; price: number; ts: number }

function chartConfig(filter: string): { interval: string; limit: number } {
  if (filter === "7D") return { interval: "4h", limit: 42 }
  if (filter === "1M") return { interval: "1d", limit: 30 }
  if (filter === "3M") return { interval: "1d", limit: 90 }
  if (filter === "1Y") return { interval: "1w", limit: 52 }
  return { interval: "30m", limit: 48 } // 1D
}

function formatChartLabel(ts: number, filter: string): string {
  const d = new Date(ts)
  if (filter === "1D") return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  if (filter === "7D") return d.toLocaleDateString([], { weekday: "short", day: "numeric" })
  return d.toLocaleDateString([], { month: "short", day: "numeric" })
}

function StatCard({ title, value, sub, icon: Icon, trend }: any) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card shadow-sm p-5">
      <div className="flex items-start justify-between mb-3">
        <p className="text-sm text-muted-foreground font-medium">{title}</p>
        <div className="p-2 rounded-lg bg-blue-600/10 border border-blue-500/20">
          <Icon className="h-4 w-4 text-blue-400" />
        </div>
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      {sub && <p className={`text-xs mt-1 ${trend === "up" ? "text-green-400" : trend === "down" ? "text-red-400" : "text-muted-foreground"}`}>{sub}</p>}
    </div>
  )
}

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xl">
        <p className="text-xs text-muted-foreground mb-1">Price</p>
        <p className="text-sm font-bold text-foreground">${payload[0].value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
      </div>
    )
  }
  return null
}

export default function DashboardPage() {
  const { user } = useAuth()
  const [coins, setCoins] = useState<Record<string, CoinData>>({})
  const [selected, setSelected] = useState("BTCUSDT")
  const [timeFilter, setTimeFilter] = useState("1D")
  const [chartData, setChartData] = useState<ChartPoint[]>([])
  const [chartLoading, setChartLoading] = useState(false)
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const historyRef = useRef<Record<string, number[]>>({})

  // Watchlist state
  const [watchlist, setWatchlist] = useState<string[]>([])
  const [watchlistLoading, setWatchlistLoading] = useState(true)
  const [showAddWatchlist, setShowAddWatchlist] = useState(false)
  const [watchlistAnalysis, setWatchlistAnalysis] = useState("")
  const [analyzingWatchlist, setAnalyzingWatchlist] = useState(false)

  // ── Initialize coins ───────────────────────────────────────────────────
  const initCoins = useCallback(() => {
    const init: Record<string, CoinData> = {}
    // Merge main coins + all watchlist-available coins
    const allSymbols = new Set([...COINS.map(c => c.symbol), ...Object.keys(ALL_WATCHLIST_COINS)])
    allSymbols.forEach(sym => {
      const info = ALL_WATCHLIST_COINS[sym] || COINS.find(c => c.symbol === sym)
      if (!info) return
      const base: Record<string, number> = { BTCUSDT: 68000, ETHUSDT: 3500, SOLUSDT: 145, BNBUSDT: 570, ADAUSDT: 0.45, XRPUSDT: 0.65, DOGEUSDT: 0.15, DOTUSDT: 8.2, AVAXUSDT: 38.5, MATICUSDT: 0.7, LINKUSDT: 15.5, LTCUSDT: 85, UNIUSDT: 7.8, AAVEUSDT: 95, ATOMUSDT: 9.5 }
      historyRef.current[sym] = []
      init[sym] = { symbol: sym, name: info.name, icon: info.icon, price: base[sym] || 100, change: 0, high: (base[sym] || 100) * 1.02, low: (base[sym] || 100) * 0.98, volume: "–", history: [] }
    })
    setCoins(init)
    setChartData([])
  }, [])

  useEffect(() => {
    initCoins()
    const allSymbols = [...new Set([...COINS.map(c => c.symbol), ...Object.keys(ALL_WATCHLIST_COINS)])]
    const streams = allSymbols.map(s => `${s.toLowerCase()}@ticker`).join("/")
    // Combined stream URL (correct format for multiple streams)
    const url = `wss://stream.binance.com:9443/stream?streams=${streams}`

    let ws: WebSocket
    let reconnectTimer: ReturnType<typeof setTimeout>

    function connect() {
      ws = new WebSocket(url)
      wsRef.current = ws
      ws.onopen  = () => setConnected(true)
      ws.onclose = () => {
        setConnected(false)
        reconnectTimer = setTimeout(connect, 3000)
      }
      ws.onerror = () => ws.close()
      ws.onmessage = (ev) => {
        // Combined stream wraps payload in { stream, data }
        const msg = JSON.parse(ev.data)
        const d = msg.data ?? msg
        const price  = parseFloat(d.c)
        const change = parseFloat(d.P)
        historyRef.current[d.s] = [...(historyRef.current[d.s] || []).slice(-49), price]
        setCoins(prev => ({
          ...prev,
          [d.s]: {
            ...prev[d.s],
            price,
            change,
            high:    parseFloat(d.h),
            low:     parseFloat(d.l),
            volume:  (parseFloat(d.v) / 1e6).toFixed(1) + "M",
            history: historyRef.current[d.s],
          }
        }))
      }
    }

    connect()
    return () => { clearTimeout(reconnectTimer); ws?.close() }
  }, [initCoins])

  // ── Watchlist from Firestore ────────────────────────────────────────────
  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(
      collection(db, "users", user.uid, "watchlist"),
      (snap) => {
        setWatchlist(snap.docs.map(d => d.data().symbol as string))
        setWatchlistLoading(false)
      }
    )
    return unsub
  }, [user])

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
    snap.docs.forEach(d => deleteDoc(doc(db, "users", user.uid, "watchlist", d.id)))
  }

  const analyzeWatchlist = async () => {
    if (watchlist.length === 0) return
    setAnalyzingWatchlist(true)
    const data = watchlist.map(sym => {
      const c = coins[sym]
      return c ? { symbol: sym, name: c.name, price: c.price, change24h: c.change.toFixed(2) + "%", high: c.high, low: c.low } : { symbol: sym }
    })
    const result = await analyzePortfolioAction({
      type: "watchlist_analysis",
      coins: data,
      instruction: "Analyze these watchlisted coins. For each, give a 1-line insight (trend, support/resistance, recommendation). Then give an overall market outlook summary at the end."
    })
    setWatchlistAnalysis(result)
    setAnalyzingWatchlist(false)
  }

  const selectedCoin = coins[selected]

  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      if (!selected) return
      setChartLoading(true)
      try {
        const { interval, limit } = chartConfig(timeFilter)
        const url = `https://api.binance.com/api/v3/klines?symbol=${selected}&interval=${interval}&limit=${limit}`
        const res = await fetch(url, { cache: "no-store" })
        if (!res.ok) throw new Error(`Failed to fetch chart data: ${res.status}`)
        const rows = await res.json() as [number, string, string, string, string, string, number, string, number, string, string, string][]
        const points: ChartPoint[] = rows.map((r) => ({
          ts: Number(r[0]),
          time: formatChartLabel(Number(r[0]), timeFilter),
          price: parseFloat(r[4]),
        }))
        if (!cancelled) setChartData(points)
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

  const periodHigh = useMemo(
    () => (chartData.length > 0 ? Math.max(...chartData.map((p) => p.price)) : selectedCoin?.high ?? 0),
    [chartData, selectedCoin?.high]
  )
  const periodLow = useMemo(
    () => (chartData.length > 0 ? Math.min(...chartData.map((p) => p.price)) : selectedCoin?.low ?? 0),
    [chartData, selectedCoin?.low]
  )

  const availableToAdd = Object.keys(ALL_WATCHLIST_COINS).filter(s => !watchlist.includes(s))

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Market Cap" value="$2.41T" sub="+3.2% this week" icon={DollarSign} trend="up" />
        <StatCard title="BTC Dominance" value="52.4%" sub="-0.3% today" icon={BarChart2} trend="down" />
        <StatCard title="24h Volume" value="$144B" sub="+18% vs avg" icon={Activity} trend="up" />
        <StatCard title="Active Pairs" value="1,847" sub="Binance Global" icon={TrendingUp} trend="neutral" />
      </div>

      {/* Fear & Greed + Price Alerts Row */}
      <div className="grid md:grid-cols-2 gap-4">
        <FearGreedIndex />
        <PriceAlerts />
      </div>

      {/* ★ Watchlist Section */}
      <div className="rounded-2xl border border-border/60 overflow-hidden bg-card shadow-sm">
        <div className="flex items-center justify-between p-5 border-b border-border/60">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Star className="h-4 w-4 text-yellow-400 fill-yellow-400" />
            My Watchlist
            <span className="text-xs text-muted-foreground font-normal">({watchlist.length} coins)</span>
          </h2>
          <div className="flex gap-2">
            {watchlist.length > 0 && (
              <button
                onClick={analyzeWatchlist}
                disabled={analyzingWatchlist}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border border-transparent dark:border-purple-500/30 bg-purple-600 text-white hover:bg-purple-700 dark:bg-purple-600/20 dark:text-purple-300 dark:hover:bg-purple-600/30 transition-colors disabled:opacity-50"
              >
                {analyzingWatchlist ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Brain className="h-3.5 w-3.5" />}
                AI Analyze
              </button>
            )}
            <button
              onClick={() => setShowAddWatchlist(!showAddWatchlist)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" /> Add Coin
            </button>
          </div>
        </div>

        {/* Add coin picker */}
        {showAddWatchlist && (
          <div className="px-5 py-3 border-b border-border/60 bg-blue-600/5">
            <p className="text-xs text-muted-foreground mb-2 font-medium">Click to add to watchlist:</p>
            <div className="flex flex-wrap gap-2">
              {availableToAdd.map(sym => {
                const info = ALL_WATCHLIST_COINS[sym]
                return (
                  <button
                    key={sym}
                    onClick={() => addToWatchlist(sym)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-border hover:border-blue-500/40 hover:bg-blue-600/10 text-muted-foreground hover:text-foreground transition-all"
                  >
                    <span>{info.icon}</span>
                    <span>{info.name}</span>
                    <Plus className="h-3 w-3 text-blue-400" />
                  </button>
                )
              })}
              {availableToAdd.length === 0 && (
                <p className="text-xs text-muted-foreground">All coins are in your watchlist!</p>
              )}
            </div>
          </div>
        )}

        {watchlistLoading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 text-blue-400 animate-spin" /></div>
        ) : watchlist.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
            <Star className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Your watchlist is empty. Add coins to track them here!</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 p-5">
            {watchlist.map(sym => {
              const c = coins[sym]
              if (!c) return null
              const isUp = c.change >= 0
              const isSelected = selected === sym
              return (
                <div
                  key={sym}
                  className={`relative rounded-2xl p-4 border text-left transition-all group ${
                    isSelected
                      ? "border-yellow-500/50 bg-yellow-600/10 shadow-lg shadow-yellow-500/5"
                      : "border-border/60 hover:border-border bg-card shadow-sm"
                  }`}
                >
                  <button
                    onClick={() => removeFromWatchlist(sym)}
                    className="absolute top-2 right-2 p-1 rounded-md text-muted-foreground hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-all"
                    title="Remove from watchlist"
                  >
                    <X className="h-3 w-3" />
                  </button>
                  <button onClick={() => setSelected(sym)} className="w-full text-left">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-lg font-bold leading-none">{c.icon}</span>
                      <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${isUp ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                        {isUp ? "+" : ""}{c.change.toFixed(2)}%
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-1">{c.name}</p>
                    <p className="text-sm font-bold text-foreground">
                      ${c.price < 1 ? c.price.toFixed(4) : c.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <div className="mt-2">
                      <Sparkline data={c.history.length > 1 ? c.history : [c.price, c.price]} color={isUp ? "#22c55e" : "#ef4444"} />
                    </div>
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* Watchlist AI Analysis */}
        {watchlistAnalysis && (
          <div className="mx-5 mb-5 rounded-xl border border-purple-200 dark:border-purple-500/20 bg-purple-50 dark:bg-purple-600/5 p-4 shadow-sm dark:shadow-none">
            <div className="flex items-center gap-2 mb-3">
              <Brain className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              <h4 className="font-semibold text-sm text-purple-800 dark:text-purple-300">Watchlist AI Insight</h4>
            </div>
            <p className="text-sm text-foreground/90 dark:text-muted-foreground whitespace-pre-wrap leading-relaxed">{watchlistAnalysis}</p>
          </div>
        )}
      </div>

      {/* Top Coins Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            Top Cryptocurrencies
            <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${connected ? "bg-green-500/10 text-green-400 border border-green-500/20" : "bg-red-500/10 text-red-400 border border-red-500/20"}`}>
              <Wifi className="h-3 w-3" />
              {connected ? "Live" : "Offline"}
            </span>
          </h2>
          <RefreshCw className="h-4 w-4 text-muted-foreground animate-spin" style={{ animationDuration: "3s" }} />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {COINS.map((c) => {
            const coin = coins[c.symbol]
            if (!coin) return null
            const isUp = coin.change >= 0
            const isSelected = selected === c.symbol
            const isWatched = watchlist.includes(c.symbol)

            return (
              <div key={c.symbol} className="relative group">
                <button
                  onClick={() => setSelected(c.symbol)}
                  className={`w-full rounded-2xl p-4 border text-left transition-all hover:scale-[1.02] ${
                    isSelected
                      ? "border-blue-500/50 bg-blue-600/10 shadow-lg shadow-blue-500/10"
                      : "border-border/60 hover:border-border bg-card shadow-sm"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-lg font-bold leading-none">{c.icon}</span>
                    <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${isUp ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                      {isUp ? "+" : ""}{coin.change.toFixed(2)}%
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-1">{c.name}</p>
                  <p className="text-sm font-bold text-foreground">
                    ${coin.price < 1 ? coin.price.toFixed(4) : coin.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <div className="mt-2">
                    <Sparkline data={coin.history.length > 1 ? coin.history : [coin.price, coin.price]} color={isUp ? "#22c55e" : "#ef4444"} />
                  </div>
                </button>
                {/* Watchlist star */}
                <button
                  onClick={() => isWatched ? removeFromWatchlist(c.symbol) : addToWatchlist(c.symbol)}
                  className={`absolute top-2 right-2 p-1 rounded-md transition-all ${
                    isWatched
                      ? "text-yellow-400 hover:text-yellow-300"
                      : "text-muted-foreground hover:text-yellow-400 opacity-0 group-hover:opacity-100"
                  }`}
                  title={isWatched ? "Remove from watchlist" : "Add to watchlist"}
                >
                  <Star className={`h-3.5 w-3.5 ${isWatched ? "fill-yellow-400" : ""}`} />
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Detailed Chart */}
      <div className="rounded-2xl border border-border/60 overflow-hidden bg-card shadow-sm">
        <div className="flex items-start justify-between p-5 border-b border-border/60">
          <div>
            {selectedCoin && (
              <>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-2xl">{selectedCoin.icon}</span>
                  <span className="text-lg font-bold">{selectedCoin.name}</span>
                  <span className={`flex items-center text-sm font-semibold ${selectedCoin.change >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {selectedCoin.change >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                    {Math.abs(selectedCoin.change).toFixed(2)}%
                  </span>
                  {watchlist.includes(selected) && <Star className="h-4 w-4 text-yellow-400 fill-yellow-400" />}
                </div>
                <p className="text-3xl font-bold">
                  ${selectedCoin.price < 1 ? selectedCoin.price.toFixed(4) : selectedCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </p>
                <div className="mt-2 text-xs text-muted-foreground">
                  <span>Vol: {selectedCoin.volume}</span>
                </div>
              </>
            )}
          </div>
          <div className="flex gap-1">
            {TIME_FILTERS.map(f => (
              <button
                key={f}
                onClick={() => setTimeFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  timeFilter === f ? "bg-blue-600 text-white" : "text-muted-foreground hover:text-foreground hover:bg-secondary/80"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="p-5 h-[350px]">
          {chartLoading ? (
            <div className="h-full flex items-center justify-center">
              <Loader2 className="h-6 w-6 text-muted-foreground animate-spin" />
            </div>
          ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="priceGradientGreen" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="priceGradientRed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
              <XAxis 
                dataKey="time" 
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} 
                tickLine={false} 
                axisLine={false} 
                minTickGap={30} 
              />
              <YAxis 
                domain={["auto", "auto"]} 
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} 
                tickLine={false} 
                axisLine={false} 
                tickFormatter={(val) => `$${val > 1000 ? (val/1000).toFixed(1) + 'k' : val}`} 
                width={60} 
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="price"
                stroke={selectedCoin?.change >= 0 ? "#10b981" : "#ef4444"}
                strokeWidth={2}
                fill={selectedCoin?.change >= 0 ? "url(#priceGradientGreen)" : "url(#priceGradientRed)"}
                dot={false}
                activeDot={{ r: 4, fill: selectedCoin?.change >= 0 ? "#10b981" : "#ef4444" }}
              />
            </AreaChart>
          </ResponsiveContainer>
          )}
        </div>
        {selectedCoin && (
          <div className="px-5 py-4 border-t border-border/60 bg-muted/20 grid grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Current Price</p>
              <p className="text-sm font-bold text-foreground">
                ${selectedCoin.price < 1 ? selectedCoin.price.toFixed(4) : selectedCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Period High</p>
              <p className="text-sm font-bold text-green-400">
                ${periodHigh.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Period Low</p>
              <p className="text-sm font-bold text-red-400">
                ${periodLow.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
