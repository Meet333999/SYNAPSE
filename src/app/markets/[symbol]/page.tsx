"use client"

import { useState, useEffect, useRef, use } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft, ArrowUpRight, ArrowDownRight, Star, Brain,
  Activity, BarChart2, DollarSign, Clock, Globe, TrendingUp,
  TrendingDown, Zap, Loader2, ExternalLink, Copy, Check
} from "lucide-react"
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts"
import { useAuth } from "@/context/AuthContext"
import { db } from "@/lib/firebase"
import { collection, addDoc, deleteDoc, doc, getDocs, query, where, serverTimestamp } from "firebase/firestore"
import { analyzeCoinWithOllamaAction, type CoinAnalysisResult } from "@/app/actions"

// ── Coin metadata ──────────────────────────────────────────────────────────
const COIN_META: Record<string, {
  name: string; icon: string; color: string;
  website: string; explorer: string;
  launched: string; consensus: string; maxSupply: string;
  description: string;
}> = {
  btc: {
    name: "Bitcoin", icon: "₿", color: "#F7931A",
    website: "bitcoin.org", explorer: "blockchain.com",
    launched: "Jan 2009", consensus: "Proof of Work (SHA-256)", maxSupply: "21,000,000 BTC",
    description: "Bitcoin is the first decentralized cryptocurrency, created by the pseudonymous Satoshi Nakamoto. It operates on a peer-to-peer network using blockchain technology to enable trustless transactions without intermediaries. Bitcoin is widely regarded as digital gold and serves as a store of value and medium of exchange."
  },
  eth: {
    name: "Ethereum", icon: "Ξ", color: "#627EEA",
    website: "ethereum.org", explorer: "etherscan.io",
    launched: "Jul 2015", consensus: "Proof of Stake (Casper)", maxSupply: "No hard cap",
    description: "Ethereum is a decentralized platform that enables smart contracts and decentralized applications (dApps). After transitioning to Proof of Stake via 'The Merge', Ethereum significantly reduced its energy consumption. It powers the largest ecosystem of DeFi, NFTs, and Web3 applications."
  },
  sol: {
    name: "Solana", icon: "◎", color: "#9945FF",
    website: "solana.com", explorer: "solscan.io",
    launched: "Mar 2020", consensus: "Proof of History + Proof of Stake", maxSupply: "No hard cap",
    description: "Solana is a high-performance blockchain supporting 65,000+ TPS with sub-second finality and minimal fees. Known for its Proof of History consensus mechanism, Solana has become a leading platform for DeFi, NFTs, and consumer applications."
  },
  bnb: {
    name: "BNB", icon: "B", color: "#F0B90B",
    website: "bnbchain.org", explorer: "bscscan.com",
    launched: "Jul 2017", consensus: "Proof of Staked Authority", maxSupply: "200,000,000 BNB",
    description: "BNB is the native token of BNB Chain (formerly Binance Smart Chain) and powers the Binance ecosystem. It's used for trading fee discounts, transaction fees, and various DeFi protocols. Quarterly token burns reduce the supply over time."
  },
  ada: {
    name: "Cardano", icon: "₳", color: "#0033AD",
    website: "cardano.org", explorer: "cardanoscan.io",
    launched: "Sep 2017", consensus: "Ouroboros Proof of Stake", maxSupply: "45,000,000,000 ADA",
    description: "Cardano is a research-driven blockchain platform built on peer-reviewed academic research. Founded by Ethereum co-founder Charles Hoskinson, it uses the Ouroboros PoS protocol and aims to provide a secure and scalable infrastructure for dApps and smart contracts."
  },
  xrp: {
    name: "XRP", icon: "✕", color: "#23292F",
    website: "ripple.com", explorer: "xrpscan.com",
    launched: "Jun 2012", consensus: "XRP Ledger Consensus", maxSupply: "100,000,000,000 XRP",
    description: "XRP is the native digital asset of the XRP Ledger, designed for fast, low-cost cross-border payments. Ripple Labs, the company behind XRP, partners with financial institutions worldwide to facilitate real-time global money transfers."
  },
  doge: {
    name: "Dogecoin", icon: "Ð", color: "#C2A633",
    website: "dogecoin.com", explorer: "dogechain.info",
    launched: "Dec 2013", consensus: "Proof of Work (Scrypt)", maxSupply: "No hard cap (inflationary)",
    description: "Dogecoin started as a joke cryptocurrency featuring the Shiba Inu meme but has grown into a widely adopted digital currency. Known for its active community and low transaction fees, DOGE is used for tipping, micropayments, and charitable donations."
  },
  dot: {
    name: "Polkadot", icon: "●", color: "#E6007A",
    website: "polkadot.network", explorer: "polkascan.io",
    launched: "May 2020", consensus: "Nominated Proof of Stake", maxSupply: "No hard cap (inflationary)",
    description: "Polkadot is a multi-chain protocol enabling interoperability between different blockchains (parachains). Created by Ethereum co-founder Dr. Gavin Wood, it allows specialized chains to exchange information and transactions in a trustless way."
  },
  avax: {
    name: "Avalanche", icon: "▲", color: "#E84142",
    website: "avax.network", explorer: "snowtrace.io",
    launched: "Sep 2020", consensus: "Avalanche Consensus (PoS)", maxSupply: "720,000,000 AVAX",
    description: "Avalanche is a smart contracts platform with near-instant finality and high throughput. Its unique subnet architecture allows customizable, application-specific blockchains. Avalanche is popular for DeFi, gaming, and enterprise solutions."
  },
  matic: {
    name: "Polygon", icon: "⬡", color: "#8247E5",
    website: "polygon.technology", explorer: "polygonscan.com",
    launched: "Oct 2017", consensus: "Proof of Stake", maxSupply: "10,000,000,000 MATIC",
    description: "Polygon is an Ethereum Layer 2 scaling solution providing faster and cheaper transactions. It supports a growing ecosystem of dApps and has expanded to include zkEVM technology, positioning itself as a leader in Ethereum scalability."
  },
  link: {
    name: "Chainlink", icon: "⬡", color: "#375BD2",
    website: "chain.link", explorer: "etherscan.io",
    launched: "Sep 2017", consensus: "Decentralized Oracle Network", maxSupply: "1,000,000,000 LINK",
    description: "Chainlink is the leading decentralized oracle network, connecting smart contracts to real-world data, events, and payments. Its price feeds and VRF services are critical infrastructure used by most major DeFi protocols across multiple blockchains."
  },
  ltc: {
    name: "Litecoin", icon: "Ł", color: "#BFBBBB",
    website: "litecoin.org", explorer: "blockchair.com/litecoin",
    launched: "Oct 2011", consensus: "Proof of Work (Scrypt)", maxSupply: "84,000,000 LTC",
    description: "Litecoin is one of the earliest Bitcoin alternatives, created by Charlie Lee. It offers faster block times (2.5 min) and lower fees than Bitcoin, making it suitable for everyday transactions. Often called 'digital silver' to Bitcoin's 'digital gold'."
  },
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

function formatPrice(n: number) {
  if (n < 0.01) return "$" + n.toFixed(6)
  if (n < 1) return "$" + n.toFixed(4)
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatUSD(n: number) {
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B"
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M"
  return "$" + n.toLocaleString()
}

const ChartTooltip = ({ active, payload }: any) => {
  if (active && payload?.[0]) {
    return (
      <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xl">
        <p className="text-xs text-muted-foreground">Price</p>
        <p className="text-sm font-bold">{formatPrice(payload[0].value)}</p>
      </div>
    )
  }
  return null
}

export default function CoinProfilePage({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = use(params)
  const router = useRouter()
  const { user } = useAuth()

  const meta = COIN_META[symbol]
  const ticker = symbol.toUpperCase()
  const binanceSymbol = ticker + "USDT"

  const [price, setPrice] = useState(0)
  const [change, setChange] = useState(0)
  const [high, setHigh] = useState(0)
  const [low, setLow] = useState(0)
  const [volume, setVolume] = useState(0)
  const [openPrice, setOpenPrice] = useState(0)
  const [timeFilter, setTimeFilter] = useState("1D")
  const [chartData, setChartData] = useState<ChartPoint[]>([])
  const [chartLoading, setChartLoading] = useState(false)
  const [isWatched, setIsWatched] = useState(false)
  const [aiInsight, setAiInsight] = useState<CoinAnalysisResult | string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [copied, setCopied] = useState(false)

  const wsRef = useRef<WebSocket | null>(null)

  // WebSocket for live price
  useEffect(() => {
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${binanceSymbol.toLowerCase()}@ticker`)
    wsRef.current = ws
    ws.onmessage = (ev) => {
      const d = JSON.parse(ev.data)
      setPrice(parseFloat(d.c))
      setChange(parseFloat(d.P))
      setHigh(parseFloat(d.h))
      setLow(parseFloat(d.l))
      setVolume(parseFloat(d.q))
      setOpenPrice(parseFloat(d.o))
    }
    return () => ws.close()
  }, [binanceSymbol])

  // Real historical chart from Binance klines
  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      setChartLoading(true)
      try {
        const { interval, limit } = chartConfig(timeFilter)
        const url = `https://api.binance.com/api/v3/klines?symbol=${binanceSymbol}&interval=${interval}&limit=${limit}`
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
  }, [binanceSymbol, timeFilter])

  // Check watchlist
  useEffect(() => {
    if (!user) return
    const check = async () => {
      const q = query(collection(db, "users", user.uid, "watchlist"), where("symbol", "==", binanceSymbol))
      const snap = await getDocs(q)
      setIsWatched(!snap.empty)
    }
    check()
  }, [user, binanceSymbol])

  const toggleWatchlist = async () => {
    if (!user) return
    if (isWatched) {
      const q = query(collection(db, "users", user.uid, "watchlist"), where("symbol", "==", binanceSymbol))
      const snap = await getDocs(q)
      snap.docs.forEach(d => deleteDoc(doc(db, "users", user.uid, "watchlist", d.id)))
      setIsWatched(false)
    } else {
      await addDoc(collection(db, "users", user.uid, "watchlist"), { symbol: binanceSymbol, createdAt: serverTimestamp() })
      setIsWatched(true)
    }
  }

  const analyzeWithAI = async () => {
    if (!meta || price === 0) return
    setAnalyzing(true)
    const result = await analyzeCoinWithOllamaAction({
      symbol: ticker,
      name: meta.name,
      price,
      change,
      high,
      low,
      volume,
    })
    setAiInsight(result)
    setAnalyzing(false)
  }

  const copyTicker = () => {
    navigator.clipboard.writeText(ticker)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!meta) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <p className="text-lg font-semibold">Coin not found</p>
        <button onClick={() => router.push("/markets")} className="flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300">
          <ArrowLeft className="h-4 w-4" /> Back to Markets
        </button>
      </div>
    )
  }

  const isUp = change >= 0
  const priceRange = high - low
  const currentPosition = high > 0 ? ((price - low) / priceRange) * 100 : 50

  return (
    <div className="space-y-6">
      {/* Back button */}
      <button onClick={() => router.push("/markets")} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back to Markets
      </button>

      {/* Hero Section */}
      <div className="rounded-2xl border border-border/60 overflow-hidden bg-card">
        <div className="p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl flex items-center justify-center text-3xl font-bold" style={{ background: meta.color + "22", border: `1px solid ${meta.color}44` }}>
                {meta.icon}
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold">{meta.name}</h1>
                  <button onClick={copyTicker} className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-secondary/60 border border-border text-xs text-muted-foreground hover:text-foreground transition-colors">
                    {ticker}
                    {copied ? <Check className="h-3 w-3 text-green-400" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-3xl md:text-4xl font-bold">{price > 0 ? formatPrice(price) : "Loading..."}</span>
                  {price > 0 && (
                    <span className={`flex items-center gap-1 text-lg font-semibold ${isUp ? "text-green-400" : "text-red-400"}`}>
                      {isUp ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownRight className="h-5 w-5" />}
                      {Math.abs(change).toFixed(2)}%
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={toggleWatchlist}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                  isWatched
                    ? "bg-yellow-600/15 border-yellow-500/30 text-yellow-400 hover:bg-yellow-600/25"
                    : "border-border hover:border-blue-500/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                <Star className={`h-4 w-4 ${isWatched ? "fill-yellow-400 text-yellow-400" : ""}`} />
                {isWatched ? "Watching" : "Watch"}
              </button>
              <button
                onClick={analyzeWithAI}
                disabled={analyzing || price === 0}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-transparent dark:border-purple-500/30 bg-purple-600 text-white hover:bg-purple-700 dark:bg-purple-600/20 dark:text-purple-300 dark:hover:bg-purple-600/30 transition-colors disabled:opacity-50"
              >
                {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
                AI Analyze
              </button>
            </div>
          </div>

          {/* Quick Stats Row */}
          {price > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-6">
              {[
                { label: "24h High", value: formatPrice(high), icon: TrendingUp, color: "text-green-400" },
                { label: "24h Low", value: formatPrice(low), icon: TrendingDown, color: "text-red-400" },
                { label: "24h Volume", value: formatUSD(volume), icon: Activity, color: "text-blue-400" },
                { label: "Open Price", value: formatPrice(openPrice), icon: DollarSign, color: "text-foreground" },
                { label: "Price Range", value: priceRange > 0 ? formatPrice(priceRange) : "–", icon: BarChart2, color: "text-purple-400" },
              ].map(s => (
                <div key={s.label} className="rounded-xl bg-secondary/30 border border-border/40 p-3">
                  <div className="flex items-center gap-1.5 mb-1">
                    <s.icon className="h-3 w-3 text-muted-foreground" />
                    <p className="text-[11px] text-muted-foreground">{s.label}</p>
                  </div>
                  <p className={`text-sm font-bold ${s.color}`}>{s.value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Price position bar */}
          {high > 0 && (
            <div className="mt-4">
              <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                <span>Low: {formatPrice(low)}</span>
                <span>High: {formatPrice(high)}</span>
              </div>
              <div className="w-full h-2 bg-secondary rounded-full relative overflow-hidden">
                <div className="h-full bg-gradient-to-r from-red-500 via-yellow-500 to-green-500 rounded-full" style={{ width: "100%" }} />
                <div className="absolute top-1/2 -translate-y-1/2 h-4 w-1 bg-white rounded-full shadow-lg" style={{ left: `${Math.min(Math.max(currentPosition, 2), 98)}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chart */}
      <div className="rounded-2xl border border-border/60 overflow-hidden bg-card">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
          <h3 className="font-semibold text-sm">Price Chart</h3>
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
        <div className="p-5 h-[300px]">
          {chartLoading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-6 w-6 text-muted-foreground animate-spin" />
            </div>
          ) : chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="coinGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={meta.color} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={meta.color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="time" hide />
                <YAxis domain={["auto", "auto"]} hide />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone" dataKey="price"
                  stroke={meta.color} strokeWidth={2}
                  fill="url(#coinGradient)" dot={false}
                  activeDot={{ r: 4, fill: meta.color }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-6 w-6 text-muted-foreground animate-spin" />
            </div>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* About */}
        <div className="rounded-2xl border border-border/60 p-6 bg-card">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Globe className="h-4 w-4 text-blue-400" /> About {meta.name}
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed mb-5">{meta.description}</p>

          <div className="space-y-3">
            {[
              { label: "Launched", value: meta.launched },
              { label: "Consensus", value: meta.consensus },
              { label: "Max Supply", value: meta.maxSupply },
            ].map(item => (
              <div key={item.label} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{item.label}</span>
                <span className="font-medium">{item.value}</span>
              </div>
            ))}
          </div>

          <div className="flex gap-3 mt-5">
            <a href={`https://${meta.website}`} target="_blank" rel="noopener" className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors">
              <Globe className="h-3 w-3" /> {meta.website} <ExternalLink className="h-3 w-3" />
            </a>
            <a href={`https://${meta.explorer}`} target="_blank" rel="noopener" className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors">
              <BarChart2 className="h-3 w-3" /> Explorer <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Key Metrics */}
        <div className="rounded-2xl border border-border/60 p-6 bg-card">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-blue-400" /> Key Metrics
          </h3>
          <div className="space-y-3">
            {[
              { label: "Current Price", value: price > 0 ? formatPrice(price) : "–" },
              { label: "24h Change", value: `${isUp ? "+" : ""}${change.toFixed(2)}%`, color: isUp ? "text-green-400" : "text-red-400" },
              { label: "24h High", value: high > 0 ? formatPrice(high) : "–" },
              { label: "24h Low", value: low > 0 ? formatPrice(low) : "–" },
              { label: "24h Volume", value: volume > 0 ? formatUSD(volume) : "–" },
              { label: "Bid/Ask Spread", value: priceRange > 0 ? formatPrice(priceRange) : "–" },
            ].map(item => (
              <div key={item.label} className="flex items-center justify-between text-sm py-1.5 border-b border-border/30 last:border-0">
                <span className="text-muted-foreground">{item.label}</span>
                <span className={`font-medium ${"color" in item ? item.color : "text-foreground"}`}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AI Insight */}
      {aiInsight && (
        <div className="rounded-2xl border border-purple-200 dark:border-purple-500/30 p-6 bg-purple-50 dark:bg-purple-500/10">
          <div className="flex items-center gap-2 mb-4">
            <Brain className="h-5 w-5 text-purple-600 dark:text-purple-400" />
            <h3 className="font-semibold text-purple-800 dark:text-purple-300">AI Analysis — {meta.name}</h3>
            <span className="text-xs text-muted-foreground border border-border px-2 py-0.5 rounded-full ml-auto bg-white dark:bg-transparent">Ollama · llama3.1:8b</span>
          </div>
          {typeof aiInsight === "string" ? (
            <p className="text-sm text-red-400">{aiInsight}</p>
          ) : (
            <div className="space-y-4">
              {/* Trend / Momentum / Risk badges */}
              <div className="flex flex-wrap gap-2">
                <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  aiInsight.trend?.toLowerCase().includes("bull") ? "bg-green-100 dark:bg-green-500/15 border-green-300 dark:border-green-500/30 text-green-700 dark:text-green-400" :
                  aiInsight.trend?.toLowerCase().includes("bear") ? "bg-red-100 dark:bg-red-500/15 border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400" :
                  "bg-yellow-100 dark:bg-yellow-500/15 border-yellow-300 dark:border-yellow-500/30 text-yellow-700 dark:text-yellow-400"
                }`}>
                  📈 {aiInsight.trend}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold border bg-blue-100 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/30 text-blue-700 dark:text-blue-400">
                  ⚡ {aiInsight.momentum}
                </span>
                <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  aiInsight.risk?.toLowerCase().includes("low") ? "bg-green-100 dark:bg-green-500/15 border-green-300 dark:border-green-500/30 text-green-700 dark:text-green-400" :
                  aiInsight.risk?.toLowerCase().includes("high") ? "bg-red-100 dark:bg-red-500/15 border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400" :
                  "bg-yellow-100 dark:bg-yellow-500/15 border-yellow-300 dark:border-yellow-500/30 text-yellow-700 dark:text-yellow-400"
                }`}>
                  🛡 Risk: {aiInsight.risk}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold border bg-purple-100 dark:bg-purple-500/15 border-purple-300 dark:border-purple-500/30 text-purple-700 dark:text-purple-400 ml-auto">
                  Confidence: {aiInsight.confidence}
                </span>
              </div>

              {/* Outlook sections */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-white dark:bg-secondary/30 border border-purple-100 dark:border-border/40 p-4 shadow-sm dark:shadow-none">
                  <p className="text-xs font-semibold text-muted-foreground mb-2">📅 Short-Term Outlook (1-2 weeks)</p>
                  <p className="text-sm text-foreground/90 leading-relaxed">{aiInsight.short_term_outlook}</p>
                </div>
                <div className="rounded-xl bg-white dark:bg-secondary/30 border border-purple-100 dark:border-border/40 p-4 shadow-sm dark:shadow-none">
                  <p className="text-xs font-semibold text-muted-foreground mb-2">🔭 Long-Term Outlook (1-3 months)</p>
                  <p className="text-sm text-foreground/90 leading-relaxed">{aiInsight.long_term_outlook}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Trade Links */}
      <div className="rounded-2xl border border-border/60 p-5 flex flex-wrap items-center justify-between gap-4 bg-card">
        <div>
          <p className="font-semibold text-sm">Trade {meta.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Available on major exchanges</p>
        </div>
        <div className="flex gap-2">
          <a
            href={`https://www.binance.com/en/trade/${ticker}_USDT`}
            target="_blank" rel="noopener"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
          >
            Trade on Binance <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href={`https://www.coingecko.com/en/coins/${meta.name.toLowerCase()}`}
            target="_blank" rel="noopener"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
          >
            CoinGecko <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  )
}
