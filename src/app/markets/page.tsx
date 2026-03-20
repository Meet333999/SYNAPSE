"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { ArrowUpRight, ArrowDownRight, Search, TrendingUp, ChevronRight, Star, Loader2, RefreshCw } from "lucide-react"

const FAVORITES_KEY = "synapse_market_favorites"

interface CoinRow {
  symbol: string
  name: string
  ticker: string
  price: number
  change: number
  high: number
  low: number
  volume: number
}

// Static list for common coins we know names for
const KNOWN_NAMES: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB",
  ADA: "Cardano", XRP: "XRP", DOGE: "Dogecoin", DOT: "Polkadot",
  AVAX: "Avalanche", MATIC: "Polygon", LINK: "Chainlink", LTC: "Litecoin",
  UNI: "Uniswap", AAVE: "Aave", ATOM: "Cosmos", NEAR: "NEAR Protocol",
  FTM: "Fantom", ALGO: "Algorand", ICP: "Internet Computer", MANA: "Decentraland",
  SAND: "The Sandbox", AXS: "Axie Infinity", GALA: "Gala", ENJ: "Enjin",
  CHZ: "Chiliz", VET: "VeChain", ONE: "Harmony", EOS: "EOS",
  TRX: "TRON", XLM: "Stellar", THETA: "Theta", FIL: "Filecoin",
  ETC: "Ethereum Classic", BCH: "Bitcoin Cash", ZEC: "Zcash", XMR: "Monero",
  SUSHI: "SushiSwap", COMP: "Compound", MKR: "Maker", SNX: "Synthetix",
  CRV: "Curve", YFI: "Yearn Finance", BAT: "Basic Attention Token", ZIL: "Zilliqa",
  WAVES: "Waves", DASH: "Dash", NEO: "NEO", ONT: "Ontology",
  OP: "Optimism", ARB: "Arbitrum", APE: "ApeCoin", GMT: "STEPN",
  LDO: "Lido DAO", QNT: "Quant", GRT: "The Graph", FLOW: "Flow",
  EGLD: "MultiversX", HBAR: "Hedera", INJ: "Injective", STX: "Stacks",
  KAVA: "Kava", ROSE: "Oasis", SUI: "Sui", APT: "Aptos",
  SEI: "Sei", TIA: "Celestia", PYTH: "Pyth Network", JTO: "Jito",
  BONK: "Bonk", WIF: "dogwifhat", PEPE: "Pepe", SHIB: "Shiba Inu",
  FLOKI: "Floki", TURBO: "Turbo",
}

function formatPrice(n: number) {
  if (n <= 0) return "–"
  if (n < 0.01) return n.toFixed(6)
  if (n < 1) return n.toFixed(4)
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function MarketsPage() {
  const router = useRouter()
  const [coins, setCoins] = useState<Record<string, CoinRow>>({})
  const [allSymbols, setAllSymbols] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<"price" | "change" | "volume">("volume")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const [favorites, setFavorites] = useState<string[]>([])
  const wsRef = useRef<WebSocket | null>(null)
  const [wsConnected, setWsConnected] = useState(false)

  // Load favorites from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_KEY)
      if (saved) setFavorites(JSON.parse(saved))
    } catch { /* ignore */ }
  }, [])

  // Fetch all USDT pairs from Binance exchangeInfo
  const fetchAllPairs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("https://api.binance.com/api/v3/exchangeInfo", { cache: "no-store" })
      const data = await res.json()
      const usdtSymbols: string[] = data.symbols
        .filter((s: { symbol: string; status: string; quoteAsset: string }) =>
          s.status === "TRADING" && s.quoteAsset === "USDT"
        )
        .map((s: { symbol: string }) => s.symbol)

      setAllSymbols(usdtSymbols)

      // Init coin map
      const init: Record<string, CoinRow> = {}
      usdtSymbols.forEach((sym) => {
        const ticker = sym.replace("USDT", "")
        init[sym] = {
          symbol: sym,
          name: KNOWN_NAMES[ticker] || ticker,
          ticker,
          price: 0, change: 0, high: 0, low: 0, volume: 0,
        }
      })
      setCoins(init)
    } catch (e) {
      console.error("Failed to fetch exchange info:", e)
    }
    setLoading(false)
  }, [])

  useEffect(() => { fetchAllPairs() }, [fetchAllPairs])

  // WebSocket — subscribe to all pairs in batches (Binance supports up to ~1024 streams)
  useEffect(() => {
    if (allSymbols.length === 0) return

    // Limit to first 400 pairs for performance; user can search for others
    const subset = allSymbols.slice(0, 400)
    const streams = subset.map(s => `${s.toLowerCase()}@miniTicker`).join("/")
    const ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`)
    wsRef.current = ws
    ws.onopen = () => setWsConnected(true)
    ws.onclose = () => setWsConnected(false)
    ws.onerror = () => setWsConnected(false)
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data)
      const d = msg.data || msg
      setCoins(prev => {
        if (!prev[d.s]) return prev
        return {
          ...prev,
          [d.s]: {
            ...prev[d.s],
            price: parseFloat(d.c),
            change: parseFloat(d.P),
            high: parseFloat(d.h),
            low: parseFloat(d.l),
            volume: parseFloat(d.q) / 1e6,
          }
        }
      })
    }
    return () => ws.close()
  }, [allSymbols])

  const toggleFavorite = (symbol: string) => {
    setFavorites(prev => {
      const next = prev.includes(symbol)
        ? prev.filter(s => s !== symbol)
        : [...prev, symbol]
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next))
      return next
    })
  }

  const toggleSort = (field: typeof sort) => {
    if (sort === field) setSortDir(d => d === "asc" ? "desc" : "asc")
    else { setSort(field); setSortDir("desc") }
  }

  // Known coin tickers that have their own detail page
  const DETAIL_TICKERS = new Set([
    "BTC", "ETH", "SOL", "BNB", "ADA", "XRP", "DOGE", "DOT", "AVAX", "MATIC", "LINK", "LTC"
  ])

  const allCoins = Object.values(coins)

  const favoritedCoins = allCoins.filter(c => favorites.includes(c.symbol))
  const normalCoins = allCoins.filter(c => !favorites.includes(c.symbol))

  function filterAndSort(arr: CoinRow[]) {
    return arr
      .filter(c => {
        if (!search.trim()) return true
        const q = search.toLowerCase()
        return c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q)
      })
      .sort((a, b) => {
        const va = a[sort], vb = b[sort]
        return sortDir === "desc" ? vb - va : va - vb
      })
  }

  const displayedFavorites = filterAndSort(favoritedCoins)
  const displayedNormal = filterAndSort(normalCoins)
  const displayed = [...displayedFavorites, ...displayedNormal]
  const totalDisplayed = displayed.length

  const renderRow = (coin: CoinRow, isFav: boolean) => {
    const isUp = coin.change >= 0
    const hasDetailPage = DETAIL_TICKERS.has(coin.ticker)
    return (
      <tr
        key={coin.symbol}
        onClick={() => hasDetailPage ? router.push(`/markets/${coin.ticker.toLowerCase()}`) : undefined}
        className={`border-b border-border/30 transition-colors group ${hasDetailPage ? "hover:bg-blue-600/5 cursor-pointer" : "hover:bg-white/2"}`}
      >
        <td className="px-5 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={(e) => { e.stopPropagation(); toggleFavorite(coin.symbol) }}
              className={`p-1 rounded-md transition-colors flex-shrink-0 ${isFav ? "text-yellow-400 hover:text-yellow-300" : "text-muted-foreground hover:text-yellow-400 opacity-0 group-hover:opacity-100"}`}
              title={isFav ? "Remove from favorites" : "Add to favorites"}
            >
              <Star className={`h-3.5 w-3.5 ${isFav ? "fill-yellow-400" : ""}`} />
            </button>
            <div className="h-7 w-7 rounded-full bg-blue-600/20 border border-blue-500/20 flex items-center justify-center text-xs font-bold text-blue-300 flex-shrink-0">
              {coin.ticker.charAt(0)}
            </div>
            <div>
              <p className="font-semibold text-sm">{coin.ticker}</p>
              <p className="text-xs text-muted-foreground truncate max-w-[120px]">{coin.name}</p>
            </div>
          </div>
        </td>
        <td className="px-5 py-3 text-right font-mono text-sm font-medium">
          ${coin.price > 0 ? formatPrice(coin.price) : "–"}
        </td>
        <td className="px-5 py-3 text-right">
          <span className={`inline-flex items-center gap-0.5 text-sm font-semibold ${isUp ? "text-green-400" : "text-red-400"}`}>
            {isUp ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            {Math.abs(coin.change).toFixed(2)}%
          </span>
        </td>
        <td className="px-5 py-3 text-right text-sm text-muted-foreground font-mono">
          {coin.high > 0 ? "$" + formatPrice(coin.high) : "–"}
        </td>
        <td className="px-5 py-3 text-right text-sm text-muted-foreground font-mono">
          {coin.low > 0 ? "$" + formatPrice(coin.low) : "–"}
        </td>
        <td className="px-5 py-3 text-right text-sm text-muted-foreground">
          {coin.volume > 0 ? `$${coin.volume.toFixed(1)}M` : "–"}
        </td>
        <td className="px-2 py-3">
          {hasDetailPage ? (
            <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-blue-400 transition-colors" />
          ) : (
            <div className="h-4 w-4" />
          )}
        </td>
      </tr>
    )
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search coins..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <div className={`h-1.5 w-1.5 rounded-full ${wsConnected ? "bg-green-500" : "bg-red-500"}`} />
          {wsConnected ? "Live" : "Connecting..."}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <TrendingUp className="h-3.5 w-3.5" />
          {loading ? "Loading..." : `${totalDisplayed.toLocaleString()} pairs`}
        </div>
        {favorites.length > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-yellow-400">
            <Star className="h-3.5 w-3.5 fill-yellow-400" />
            {favorites.length} favorited
          </div>
        )}
        <button
          onClick={fetchAllPairs}
          disabled={loading}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-border/60 p-16 text-center" style={{ background: "hsl(222, 47%, 13%)" }}>
          <Loader2 className="h-8 w-8 text-blue-400 animate-spin mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">Loading all Binance USDT pairs...</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border/60 overflow-hidden" style={{ background: "hsl(222, 47%, 13%)" }}>
          <table className="w-full">
            <thead>
              <tr className="border-b border-border/60 text-xs text-muted-foreground">
                <th className="text-left px-5 py-3 font-medium">Asset</th>
                <th className="text-right px-5 py-3 font-medium cursor-pointer hover:text-foreground" onClick={() => toggleSort("price")}>
                  Price {sort === "price" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                </th>
                <th className="text-right px-5 py-3 font-medium cursor-pointer hover:text-foreground" onClick={() => toggleSort("change")}>
                  24h Change {sort === "change" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                </th>
                <th className="text-right px-5 py-3 font-medium">24h High</th>
                <th className="text-right px-5 py-3 font-medium">24h Low</th>
                <th className="text-right px-5 py-3 font-medium cursor-pointer hover:text-foreground" onClick={() => toggleSort("volume")}>
                  Volume {sort === "volume" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                </th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {/* Favorites separator */}
              {displayedFavorites.length > 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-2 bg-yellow-500/5 border-b border-yellow-500/20">
                    <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-yellow-500">
                      <Star className="h-3 w-3 fill-yellow-500" /> Favorites
                    </span>
                  </td>
                </tr>
              )}
              {displayedFavorites.map(coin => renderRow(coin, true))}

              {/* All coins separator */}
              {displayedFavorites.length > 0 && displayedNormal.length > 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-2 bg-border/10 border-b border-border/30">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                      All Markets
                    </span>
                  </td>
                </tr>
              )}
              {displayedNormal.map(coin => renderRow(coin, false))}

              {displayed.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-sm text-muted-foreground">
                    No coins match &quot;{search}&quot;
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
