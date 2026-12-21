"use client"

import { useState, useEffect, use } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowDownRight,
  Star,
  Sparkles,
  Activity,
  BarChart2,
  DollarSign,
  Globe,
  TrendingUp,
  TrendingDown,
  Loader2,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react"
import { AiAnalysisPanel } from "@/components/ai/AiAnalysisPanel"
import { CryptoPredictionCard } from "@/components/ai/CryptoPredictionCard"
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
  getDocs,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore"
import { db } from "@/lib/firebase"
import { useAuth } from "@/context/AuthContext"
import { useMarketData } from "@/context/MarketDataContext"
import {
  analyzeCoinAction,
  explainForecastWithGeminiAction,
  getForecastAction,
  type CoinAnalysisResult,
  type ChronosForecastResponse,
} from "@/app/actions"
import { cn } from "@/lib/utils"

const COIN_META: Record<
  string,
  {
    name: string
    icon: string
    color: string
    website: string
    explorer: string
    launched: string
    consensus: string
    maxSupply: string
    description: string
  }
> = {
  btc: {
    name: "Bitcoin", icon: "₿", color: "#f59e0b",
    website: "bitcoin.org", explorer: "blockchain.com",
    launched: "Jan 2009", consensus: "Proof of Work (SHA-256)", maxSupply: "21,000,000 BTC",
    description: "Bitcoin is the first decentralized cryptocurrency, operating on a peer-to-peer proof-of-work blockchain network and widely treated as a digital store of value.",
  },
  eth: {
    name: "Ethereum", icon: "Ξ", color: "#3b82f6",
    website: "ethereum.org", explorer: "etherscan.io",
    launched: "Jul 2015", consensus: "Proof of Stake", maxSupply: "No hard cap",
    description: "Ethereum is a programmable settlement layer powering smart contracts, Layer-2 rollups, DeFi protocols, and decentralized applications.",
  },
  sol: {
    name: "Solana", icon: "◎", color: "#8b5cf6",
    website: "solana.com", explorer: "solscan.io",
    launched: "Mar 2020", consensus: "Proof of History + PoS", maxSupply: "No hard cap",
    description: "Solana is a high-throughput monolithic blockchain engineered for sub-second finality and low transaction fees.",
  },
  bnb: {
    name: "BNB", icon: "B", color: "#eab308",
    website: "bnbchain.org", explorer: "bscscan.com",
    launched: "Jul 2017", consensus: "Proof of Staked Authority", maxSupply: "200,000,000 BNB",
    description: "BNB is the native asset of BNB Chain, used for gas fees, staking, and ecosystem fee discounts.",
  },
  ada: {
    name: "Cardano", icon: "₳", color: "#2563eb",
    website: "cardano.org", explorer: "cardanoscan.io",
    launched: "Sep 2017", consensus: "Ouroboros PoS", maxSupply: "45,000,000,000 ADA",
    description: "Cardano is a peer-reviewed smart contract blockchain utilizing the Ouroboros Proof-of-Stake protocol.",
  },
  xrp: {
    name: "XRP", icon: "✕", color: "#64748b",
    website: "ripple.com", explorer: "xrpscan.com",
    launched: "Jun 2012", consensus: "XRP Ledger Consensus", maxSupply: "100,000,000,000 XRP",
    description: "XRP is the native digital asset of the XRP Ledger, built for low-latency cross-border settlement.",
  },
  doge: {
    name: "Dogecoin", icon: "Ð", color: "#ca8a04",
    website: "dogecoin.com", explorer: "dogechain.info",
    launched: "Dec 2013", consensus: "Proof of Work (Scrypt)", maxSupply: "No hard cap",
    description: "Dogecoin is a peer-to-peer Scrypt proof-of-work currency known for low fees and active community adoption.",
  },
  dot: {
    name: "Polkadot", icon: "●", color: "#ec4899",
    website: "polkadot.network", explorer: "polkascan.io",
    launched: "May 2020", consensus: "Nominated Proof of Stake", maxSupply: "No hard cap",
    description: "Polkadot is a multi-chain interoperability protocol connecting specialized parachains under shared security.",
  },
  avax: {
    name: "Avalanche", icon: "▲", color: "#ef4444",
    website: "avax.network", explorer: "snowtrace.io",
    launched: "Sep 2020", consensus: "Avalanche Consensus", maxSupply: "720,000,000 AVAX",
    description: "Avalanche is a smart-contract platform featuring customizable subnets and rapid finality.",
  },
  matic: {
    name: "Polygon", icon: "⬡", color: "#8b5cf6",
    website: "polygon.technology", explorer: "polygonscan.com",
    launched: "Oct 2017", consensus: "Proof of Stake", maxSupply: "10,000,000,000 MATIC",
    description: "Polygon provides Ethereum scaling infrastructure across PoS and zero-knowledge rollup chains.",
  },
  link: {
    name: "Chainlink", icon: "◈", color: "#3b82f6",
    website: "chain.link", explorer: "etherscan.io",
    launched: "Sep 2017", consensus: "Decentralized Oracle Network", maxSupply: "1,000,000,000 LINK",
    description: "Chainlink delivers tamper-resistant market data feeds and cross-chain messaging across DeFi protocols.",
  },
  ltc: {
    name: "Litecoin", icon: "Ł", color: "#94a3b8",
    website: "litecoin.org", explorer: "blockchair.com/litecoin",
    launched: "Oct 2011", consensus: "Proof of Work (Scrypt)", maxSupply: "84,000,000 LTC",
    description: "Litecoin is an early Bitcoin derivative featuring 2.5-minute block intervals and low transaction fees.",
  },
}

const TIME_FILTERS = ["1D", "7D", "1M", "3M", "1Y"]
type ChartPoint = { time: string; price: number }

function chartConfig(filter: string) {
  if (filter === "7D") return { interval: "4h", limit: 42 }
  if (filter === "1M") return { interval: "1d", limit: 30 }
  if (filter === "3M") return { interval: "1d", limit: 90 }
  if (filter === "1Y") return { interval: "1w", limit: 52 }
  return { interval: "30m", limit: 48 }
}

function formatPrice(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "—"
  if (n < 0.01) return "$" + n.toFixed(6)
  if (n < 1) return "$" + n.toFixed(4)
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatUSD(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "—"
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B"
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M"
  return "$" + n.toLocaleString()
}

export default function CoinProfilePage({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = use(params)
  const router = useRouter()
  const { user, experienceLevel } = useAuth()
  const { getTicker } = useMarketData()

  const ticker = symbol.toUpperCase()
  const binanceSymbol = `${ticker}USDT`
  const meta = COIN_META[symbol.toLowerCase()] ?? {
    name: ticker,
    icon: ticker[0] || "◈",
    color: "#3b82f6",
    website: "binance.com",
    explorer: "binance.com/en/trade/" + ticker + "_USDT",
    launched: "Spot Market",
    consensus: "Binance USDT Pair",
    maxSupply: "Market Dynamic",
    description: `${ticker}/USDT live spot market profile tracked via Binance public REST and WebSocket feeds, integrated with Chronos-2 forecasting and Gemini analysis.`,
  }

  const contextLive = getTicker(binanceSymbol)
  const [restTicker, setRestTicker] = useState<{
    price: number
    changePct: number
    high: number
    low: number
    open: number
    quoteVolume: number
  } | null>(null)

  useEffect(() => {
    if (contextLive) return
    let cancelled = false
    fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${binanceSymbol}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((row) => {
        if (!row || cancelled) return
        setRestTicker({
          price: parseFloat(row.lastPrice),
          changePct: parseFloat(row.priceChangePercent),
          high: parseFloat(row.highPrice),
          low: parseFloat(row.lowPrice),
          open: parseFloat(row.openPrice),
          quoteVolume: parseFloat(row.quoteVolume),
        })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [binanceSymbol, contextLive])

  const live = contextLive ?? restTicker

  const [timeFilter, setTimeFilter] = useState("1D")
  const [chartData, setChartData] = useState<ChartPoint[]>([])
  const [chartLoading, setChartLoading] = useState(false)
  const [isWatched, setIsWatched] = useState(false)
  const [aiInsight, setAiInsight] = useState<CoinAnalysisResult | string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [forecast, setForecast] = useState<ChronosForecastResponse | null>(null)
  const [forecastError, setForecastError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      setChartLoading(true)
      try {
        const { interval, limit } = chartConfig(timeFilter)
        const res = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${binanceSymbol}&interval=${interval}&limit=${limit}`,
          { cache: "no-store" }
        )
        const rows = (await res.json()) as Array<[number, string, string, string, string]>
        if (!cancelled) {
          setChartData(
            rows.map((r) => {
              const d = new Date(Number(r[0]))
              const time =
                timeFilter === "1D"
                  ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                  : d.toLocaleDateString([], { month: "short", day: "numeric" })
              return { time, price: parseFloat(r[4]) }
            })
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
  }, [binanceSymbol, timeFilter])

  const [forecastLoading, setForecastLoading] = useState(false)
  const [explainingForecast, setExplainingForecast] = useState(false)

  const runCoinForecast = async () => {
    setForecastLoading(true)
    setForecastError(null)
    const res = await getForecastAction(binanceSymbol, "chronos-2", false, experienceLevel, false)
    if (res.ok) setForecast(res.data)
    else setForecastError(res.error)
    setForecastLoading(false)
  }

  const explainCoinForecast = async () => {
    if (!forecast || explainingForecast) return
    setExplainingForecast(true)
    const interp = await explainForecastWithGeminiAction(forecast, experienceLevel)
    setForecast({
      ...forecast,
      geminiInterpretation: interp.text,
      geminiAvailable: interp.available,
      geminiError: interp.error,
    })
    setExplainingForecast(false)
  }

  useEffect(() => {
    if (!user) return
    getDocs(
      query(collection(db, "users", user.uid, "watchlist"), where("symbol", "==", binanceSymbol))
    ).then((snap) => setIsWatched(!snap.empty))
  }, [user, binanceSymbol])

  const toggleWatchlist = async () => {
    if (!user) return
    const q = query(collection(db, "users", user.uid, "watchlist"), where("symbol", "==", binanceSymbol))
    if (isWatched) {
      const snap = await getDocs(q)
      snap.docs.forEach((d) => deleteDoc(doc(db, "users", user.uid, "watchlist", d.id)))
      setIsWatched(false)
    } else {
      await addDoc(collection(db, "users", user.uid, "watchlist"), {
        symbol: binanceSymbol,
        createdAt: serverTimestamp(),
      })
      setIsWatched(true)
    }
  }

  const analyzeWithAI = async () => {
    if (!live) return
    setAnalyzing(true)
    const result = await analyzeCoinAction({
      symbol: ticker,
      name: meta.name,
      price: live.price,
      change: live.changePct,
      high: live.high,
      low: live.low,
      volume: live.quoteVolume,
      experienceLevel,
    })
    setAiInsight(result)
    setAnalyzing(false)
  }

  const price = live?.price ?? 0
  const change = live?.changePct ?? 0
  const high = live?.high ?? 0
  const low = live?.low ?? 0
  const volume = live?.quoteVolume ?? 0
  const openPrice = live?.open ?? 0
  const isUp = change >= 0
  const priceRange = high - low
  const pos = priceRange > 0 ? ((price - low) / priceRange) * 100 : 50

  return (
    <div className="space-y-6">
      <button
        onClick={() => router.push("/markets")}
        className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Markets
      </button>

      {/* Hero */}
      <div className="surface-card p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-secondary border border-border flex items-center justify-center text-2xl font-bold">
              {meta.icon}
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold">{meta.name}</h1>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(ticker)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 1800)
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary border border-border text-xs font-mono text-muted-foreground hover:text-foreground"
                >
                  {ticker}
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                </button>
              </div>
              <div className="flex items-center gap-3 mt-1 tabular-nums">
                <span className="text-3xl font-mono font-bold">
                  {price > 0 ? formatPrice(price) : "Loading…"}
                </span>
                {price > 0 && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 text-sm font-mono font-semibold",
                      isUp ? "text-emerald-500" : "text-rose-500"
                    )}
                  >
                    {isUp ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                    {Math.abs(change).toFixed(2)}%
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={toggleWatchlist}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border transition-colors",
                isWatched
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                  : "border-border hover:bg-secondary text-foreground"
              )}
            >
              <Star className={cn("h-3.5 w-3.5", isWatched && "fill-amber-500")} />
              {isWatched ? "Watching" : "Watch"}
            </button>
            <button
              onClick={analyzeWithAI}
              disabled={analyzing || price === 0}
              data-loading={analyzing}
              className="btn-gemini-glow h-9 px-4 text-xs disabled:opacity-50"
            >
              <span className="btn-gemini-glow-inner">
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Gemini Analyze
              </span>
            </button>
          </div>
        </div>

        {price > 0 && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
              {[
                { label: "24h High", value: formatPrice(high), icon: TrendingUp },
                { label: "24h Low", value: formatPrice(low), icon: TrendingDown },
                { label: "24h Volume", value: formatUSD(volume), icon: Activity },
                { label: "Open Price", value: formatPrice(openPrice), icon: DollarSign },
                { label: "24h Spread", value: formatPrice(priceRange), icon: BarChart2 },
              ].map((s) => (
                <div key={s.label} className="surface-inset p-3">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <s.icon className="h-3 w-3" /> {s.label}
                  </p>
                  <p className="text-sm font-mono font-bold mt-1">{s.value}</p>
                </div>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-mono text-muted-foreground mb-1">
                <span>Low: {formatPrice(low)}</span>
                <span>High: {formatPrice(high)}</span>
              </div>
              <div className="h-2 rounded-full bg-secondary relative overflow-hidden">
                <div className="h-full w-full bg-gradient-to-r from-rose-500 via-amber-500 to-emerald-500 opacity-80" />
                <div
                  className="absolute top-1/2 -translate-y-1/2 h-3.5 w-1.5 rounded-full bg-foreground shadow"
                  style={{ left: `${Math.min(Math.max(pos, 2), 98)}%` }}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Chart + Chronos Snapshot */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 surface-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h3 className="font-semibold text-sm">Historical Price</h3>
            <div className="flex gap-1 p-1 rounded-xl bg-secondary border border-border">
              {TIME_FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setTimeFilter(f)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-mono font-semibold",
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
          <div className="p-5 h-[290px]">
            {chartLoading ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="coinArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={meta.color} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={meta.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="time" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={30} />
                  <YAxis domain={["auto", "auto"]} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickLine={false} axisLine={false} width={60} tickFormatter={(v: number) => `$${v >= 1000 ? (v / 1000).toFixed(1) + "k" : v}`} />
                  <Tooltip formatter={(val: unknown) => [formatPrice(Number(val)), "Price"]} />
                  <Area type="monotone" dataKey="price" stroke={meta.color} strokeWidth={2} fill="url(#coinArea)" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col justify-between space-y-3">
          {forecast ? (
            <CryptoPredictionCard
              symbol={ticker}
              modelLabel={forecast.modelMetadata?.displayName || "Chronos-2"}
              currentPrice={forecast.currentPrice}
              targetPrice={forecast.targetPrice}
              expectedChangePct={forecast.expectedChangePct}
              direction={forecast.direction}
              confidencePct={Math.round(forecast.confidence * 100)}
              quantiles={forecast.quantiles}
              regime={forecast.regime}
              interpretation={forecast.geminiInterpretation}
              geminiAvailable={forecast.geminiAvailable}
              geminiError={forecast.geminiError}
              stale={forecast.stale}
              fromCache={forecast.metrics?.cached}
              generatedAt={forecast.generatedAt}
              compact
              onExplainGemini={explainCoinForecast}
              explainingGemini={explainingForecast}
            />
          ) : (
            <div className="surface-card p-5 space-y-4">
              <div className="space-y-1.5">
                <p className="type-card-label text-muted-foreground">Chronos-2 Forecast</p>
                <p className="type-body-sm text-muted-foreground">
                  {forecastError ||
                    `Run on-demand 24h quantile forecasting & PELT regime check for ${ticker}.`}
                </p>
              </div>
              <button
                type="button"
                onClick={runCoinForecast}
                disabled={forecastLoading}
                data-loading={forecastLoading}
                className="btn-gemini-glow w-full h-10 px-4 text-xs"
              >
                <span className="btn-gemini-glow-inner">
                  {forecastLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {forecastLoading ? "Running Forecast…" : "Run Chronos-2 Forecast"}
                </span>
              </button>
            </div>
          )}

          <Link href="/forecast" className="btn-ink py-2.5 text-xs text-center block">
            Open Forecasting Studio →
          </Link>
        </div>
      </div>

      {/* Gemini Analysis Result */}
      {aiInsight && (
        typeof aiInsight === "string" ? (
          <AiAnalysisPanel
            title={`Gemini Analysis — ${meta.name}`}
            subtitle="Centralized Gemini"
            audienceLevel={experienceLevel}
            error={aiInsight}
            onClose={() => setAiInsight(null)}
          />
        ) : (
          <AiAnalysisPanel
            title={`Gemini Analysis — ${meta.name}`}
            subtitle="Technical positioning, momentum & multi-horizon thesis"
            badge="Centralized Gemini"
            audienceLevel={experienceLevel}
            pills={[
              {
                label: "Trend",
                value: aiInsight.trend,
                tone: aiInsight.trend.toLowerCase().includes("bull")
                  ? "positive"
                  : aiInsight.trend.toLowerCase().includes("bear")
                  ? "negative"
                  : "neutral",
              },
              { label: "Momentum", value: aiInsight.momentum, tone: "neutral" },
              {
                label: "Risk",
                value: aiInsight.risk,
                tone: aiInsight.risk.toLowerCase().includes("high") ? "negative" : "neutral",
              },
            ]}
            sections={[
              { title: "Short-Term Outlook", text: aiInsight.short_term_outlook, tone: "positive" },
              { title: "Long-Term Outlook", text: aiInsight.long_term_outlook, tone: "neutral" },
            ]}
            onClose={() => setAiInsight(null)}
          />
        )
      )}

      {/* About & External Links */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="surface-card p-6 space-y-4">
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <Globe className="h-4 w-4 text-muted-foreground" /> About {meta.name}
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed">{meta.description}</p>
          <div className="space-y-2 text-xs">
            {[
              { label: "Launched", value: meta.launched },
              { label: "Consensus", value: meta.consensus },
              { label: "Max Supply", value: meta.maxSupply },
            ].map((r) => (
              <div key={r.label} className="flex justify-between py-1 border-b border-border/60 last:border-0">
                <span className="text-muted-foreground">{r.label}</span>
                <span className="font-medium">{r.value}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-4 pt-1 text-xs">
            <a href={`https://${meta.website}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
              {meta.website} <ExternalLink className="h-3 w-3" />
            </a>
            <a href={`https://${meta.explorer}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
              Explorer <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        <div className="surface-card p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-semibold text-sm">External Spot Venues</h3>
            <p className="text-xs text-muted-foreground mt-1">
              SYNAPSE never stores exchange trading API keys. Trade directly on external venues.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={`https://www.binance.com/en/trade/${ticker}_USDT`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              Binance Spot <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={`https://www.coingecko.com/en/coins/${meta.name.toLowerCase()}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-full border border-border text-xs font-semibold hover:bg-secondary inline-flex items-center gap-1.5"
            >
              CoinGecko <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
