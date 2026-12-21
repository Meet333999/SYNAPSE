"use client"

import { Suspense, useEffect, useRef, useState, useCallback } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  ArrowUpRight,
  ArrowDownRight,
  Search,
  TrendingUp,
  ChevronRight,
  Star,
  RefreshCw,
} from "lucide-react"
import { ContentListSkeleton } from "@/components/skeletons"
import { cn } from "@/lib/utils"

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

const KNOWN_NAMES: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB",
  ADA: "Cardano", XRP: "XRP", DOGE: "Dogecoin", DOT: "Polkadot",
  AVAX: "Avalanche", MATIC: "Polygon", LINK: "Chainlink", LTC: "Litecoin",
  UNI: "Uniswap", AAVE: "Aave", ATOM: "Cosmos", NEAR: "NEAR Protocol",
  OP: "Optimism", ARB: "Arbitrum", SUI: "Sui", APT: "Aptos",
  INJ: "Injective", TIA: "Celestia", FIL: "Filecoin", TRX: "TRON",
  USDC: "USD Coin", FDUSD: "First Digital USD", TUSD: "TrueUSD", PEPE: "Pepe",
  SHIB: "Shiba Inu", WIF: "dogwifhat", BONK: "Bonk", FET: "Fetch.ai",
  RENDER: "Render", TAO: "Bittensor", TON: "Toncoin", ENA: "Ethena",
}

function formatPrice(n: number) {
  if (n <= 0) return "—"
  if (n < 0.01) return n.toFixed(6)
  if (n < 1) return n.toFixed(4)
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function MarketsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const highlight = (searchParams.get("highlight") || "").toUpperCase()

  const [coins, setCoins] = useState<Record<string, CoinRow>>({})
  const [allSymbols, setAllSymbols] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState(highlight)
  const [filterMode, setFilterMode] = useState<"all" | "gainers" | "losers" | "favorites">("all")
  const [sort, setSort] = useState<"price" | "change" | "volume">("volume")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const [favorites, setFavorites] = useState<string[]>([])
  const [wsConnected, setWsConnected] = useState(false)
  const [visibleLimit, setVisibleLimit] = useState(60)
  const wsRef = useRef<WebSocket | null>(null)
  const pendingWsRef = useRef<Record<string, Partial<CoinRow>>>({})

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_KEY)
      if (saved) setFavorites(JSON.parse(saved))
    } catch {
      // ignore
    }
  }, [])

  const fetchAllPairs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("https://api.binance.com/api/v3/ticker/24hr", { cache: "no-store" })
      const data = (await res.json()) as Array<{
        symbol: string
        lastPrice: string
        priceChangePercent: string
        highPrice: string
        lowPrice: string
        quoteVolume: string
      }>

      const usdtRows = data
        .filter(
          (r) =>
            r.symbol.endsWith("USDT") &&
            !["UPUSDT", "DOWNUSDT", "BULLUSDT", "BEARUSDT"].some((k) => r.symbol.includes(k)) &&
            parseFloat(r.lastPrice) > 0
        )
        .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))

      const init: Record<string, CoinRow> = {}
      const syms: string[] = []
      usdtRows.forEach((r) => {
        const ticker = r.symbol.replace("USDT", "")
        syms.push(r.symbol)
        init[r.symbol] = {
          symbol: r.symbol,
          name: KNOWN_NAMES[ticker] || ticker,
          ticker,
          price: parseFloat(r.lastPrice),
          change: parseFloat(r.priceChangePercent),
          high: parseFloat(r.highPrice),
          low: parseFloat(r.lowPrice),
          volume: parseFloat(r.quoteVolume) / 1e6,
        }
      })

      setAllSymbols(syms)
      setCoins(init)
    } catch (e) {
      console.error("Failed to fetch Binance markets:", e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAllPairs()
  }, [fetchAllPairs])

  useEffect(() => {
    if (allSymbols.length === 0) return
    // Single !miniTicker@arr stream covers ALL Binance spot pairs in one connection
    const ws = new WebSocket("wss://stream.binance.com:9443/ws/!miniTicker@arr")
    wsRef.current = ws
    ws.onopen = () => setWsConnected(true)
    ws.onclose = () => setWsConnected(false)
    ws.onerror = () => setWsConnected(false)
    ws.onmessage = (ev) => {
      try {
        const arr = JSON.parse(ev.data) as Array<{
          s?: string
          c?: string
          o?: string
          h?: string
          l?: string
          q?: string
        }>
        if (!Array.isArray(arr)) return
        for (const d of arr) {
          if (!d?.s || !d.s.endsWith("USDT")) continue
          const open = parseFloat(d.o || "0")
          const close = parseFloat(d.c || "0")
          if (!Number.isFinite(close) || close <= 0) continue
          const pct = open > 0 ? ((close - open) / open) * 100 : undefined
          pendingWsRef.current[d.s] = {
            price: close,
            ...(pct !== undefined && Number.isFinite(pct) ? { change: pct } : {}),
            high: parseFloat(d.h || "0"),
            low: parseFloat(d.l || "0"),
            volume: parseFloat(d.q || "0") / 1e6,
          }
        }
      } catch {
        // ignore
      }
    }

    const flushTimer = setInterval(() => {
      const batch = pendingWsRef.current
      const keys = Object.keys(batch)
      if (keys.length === 0) return
      pendingWsRef.current = {}
      setCoins((prev) => {
        const next = { ...prev }
        for (const sym of keys) {
          if (next[sym]) {
            next[sym] = { ...next[sym], ...batch[sym] }
          }
        }
        return next
      })
    }, 2000)

    return () => {
      clearInterval(flushTimer)
      ws.close()
    }
  }, [allSymbols])

  const toggleFavorite = (symbol: string) => {
    setFavorites((prev) => {
      const next = prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol]
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next))
      return next
    })
  }

  const toggleSort = (field: typeof sort) => {
    if (sort === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    else {
      setSort(field)
      setSortDir("desc")
    }
  }

  const allCoins = Object.values(coins)
  const filtered = allCoins
    .filter((c) => {
      if (filterMode === "gainers" && c.change < 0) return false
      if (filterMode === "losers" && c.change >= 0) return false
      if (filterMode === "favorites" && !favorites.includes(c.symbol)) return false
      if (!search.trim()) return true
      const q = search.toLowerCase()
      return c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q)
    })
    .sort((a, b) => {
      const aFav = favorites.includes(a.symbol) ? 1 : 0
      const bFav = favorites.includes(b.symbol) ? 1 : 0
      if (aFav !== bFav && filterMode === "all") return bFav - aFav
      return sortDir === "desc" ? b[sort] - a[sort] : a[sort] - b[sort]
    })

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter Binance USDT pairs…"
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="inline-flex p-1 rounded-xl bg-secondary border border-border">
            {(
              [
                { id: "all", label: "All" },
                { id: "gainers", label: "Gainers" },
                { id: "losers", label: "Losers" },
                { id: "favorites", label: "Favorites" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterMode(tab.id)}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-semibold transition-colors",
                  filterMode === tab.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground font-mono">
          <span className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", wsConnected ? "bg-emerald-500 live-dot" : "bg-amber-500")} />
            {wsConnected ? "Live Stream" : "Snapshot"}
          </span>
          <span className="flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5" />
            {filtered.length.toLocaleString()} pairs
          </span>
          <button
            onClick={fetchAllPairs}
            disabled={loading}
            className="p-2 rounded-full border border-border hover:bg-secondary text-foreground transition-colors disabled:opacity-50"
            aria-label="Refresh market snapshot"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="surface-card overflow-hidden">
          <div className="h-1 w-full overflow-hidden bg-secondary">
            <div className="h-full w-1/3 bg-primary animate-loading-bar" />
          </div>
          <div className="px-5 py-2">
            <ContentListSkeleton rows={6} />
          </div>
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="text-left px-5 py-3.5 font-medium">Asset</th>
                  <th
                    className="text-right px-5 py-3.5 font-medium cursor-pointer hover:text-foreground"
                    onClick={() => toggleSort("price")}
                  >
                    Price {sort === "price" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                  </th>
                  <th
                    className="text-right px-5 py-3.5 font-medium cursor-pointer hover:text-foreground"
                    onClick={() => toggleSort("change")}
                  >
                    24h Change {sort === "change" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                  </th>
                  <th className="text-right px-5 py-3.5 font-medium hidden sm:table-cell">24h High</th>
                  <th className="text-right px-5 py-3.5 font-medium hidden sm:table-cell">24h Low</th>
                  <th
                    className="text-right px-5 py-3.5 font-medium cursor-pointer hover:text-foreground"
                    onClick={() => toggleSort("volume")}
                  >
                    Volume {sort === "volume" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                  </th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filtered.slice(0, visibleLimit).map((coin) => {
                  const isUp = coin.change >= 0
                  const isFav = favorites.includes(coin.symbol)
                  const isHighlighted = highlight && coin.ticker === highlight
                  return (
                    <tr
                      key={coin.symbol}
                      onClick={() => router.push(`/markets/${coin.ticker.toLowerCase()}`)}
                      className={cn(
                        "transition-colors group hover:bg-secondary/50 cursor-pointer",
                        isHighlighted && "bg-secondary/70"
                      )}
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleFavorite(coin.symbol)
                            }}
                            className={cn(
                              "p-1 rounded-md transition-colors",
                              isFav
                                ? "text-amber-500"
                                : "text-muted-foreground hover:text-amber-500 opacity-0 group-hover:opacity-100"
                            )}
                            aria-label="Toggle favorite"
                          >
                            <Star className={cn("h-3.5 w-3.5", isFav && "fill-amber-500")} />
                          </button>
                          <div className="h-8 w-8 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-bold shrink-0">
                            {coin.ticker[0]}
                          </div>
                          <div>
                            <p className="font-semibold text-sm">{coin.ticker}</p>
                            <p className="text-xs text-muted-foreground truncate max-w-[130px]">
                              {coin.name}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-medium">
                        ${formatPrice(coin.price)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        <span
                          className={cn(
                            "inline-flex items-center gap-0.5 font-semibold",
                            isUp ? "text-emerald-500" : "text-rose-500"
                          )}
                        >
                          {isUp ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                          {Math.abs(coin.change).toFixed(2)}%
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-xs text-muted-foreground hidden sm:table-cell">
                        ${formatPrice(coin.high)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-xs text-muted-foreground hidden sm:table-cell">
                        ${formatPrice(coin.low)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-xs text-muted-foreground">
                        ${coin.volume.toFixed(1)}M
                      </td>
                      <td className="px-3 py-3">
                        <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
                      </td>
                    </tr>
                  )
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-xs text-muted-foreground">
                      No markets match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filtered.length > visibleLimit && (
            <div className="p-4 border-t border-border text-center">
              <button
                onClick={() => setVisibleLimit((v) => v + 60)}
                className="px-5 py-2 rounded-full border border-border text-xs font-semibold hover:bg-secondary transition-colors"
              >
                Show more ({filtered.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function MarketsPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-card px-5 py-2">
          <ContentListSkeleton rows={6} />
        </div>
      }
    >
      <MarketsContent />
    </Suspense>
  )
}
