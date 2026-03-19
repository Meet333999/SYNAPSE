"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowUpRight, ArrowDownRight, Search, TrendingUp, ChevronRight } from "lucide-react"

const ALL_COINS = [
  { symbol: "BTCUSDT", name: "Bitcoin", ticker: "BTC" },
  { symbol: "ETHUSDT", name: "Ethereum", ticker: "ETH" },
  { symbol: "SOLUSDT", name: "Solana", ticker: "SOL" },
  { symbol: "BNBUSDT", name: "BNB", ticker: "BNB" },
  { symbol: "ADAUSDT", name: "Cardano", ticker: "ADA" },
  { symbol: "XRPUSDT", name: "XRP", ticker: "XRP" },
  { symbol: "DOGEUSDT", name: "Dogecoin", ticker: "DOGE" },
  { symbol: "DOTUSDT", name: "Polkadot", ticker: "DOT" },
  { symbol: "AVAXUSDT", name: "Avalanche", ticker: "AVAX" },
  { symbol: "MATICUSDT", name: "Polygon", ticker: "MATIC" },
  { symbol: "LINKUSDT", name: "Chainlink", ticker: "LINK" },
  { symbol: "LTCUSDT", name: "Litecoin", ticker: "LTC" },
]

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

function formatPrice(n: number) {
  if (n < 0.01) return n.toFixed(6)
  if (n < 1) return n.toFixed(4)
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function MarketsPage() {
  const router = useRouter()
  const [coins, setCoins] = useState<Record<string, CoinRow>>(() => {
    const init: Record<string, CoinRow> = {}
    ALL_COINS.forEach(c => {
      init[c.symbol] = { ...c, price: 0, change: 0, high: 0, low: 0, volume: 0 }
    })
    return init
  })
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<"price" | "change" | "volume">("volume")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    const streams = ALL_COINS.map(c => `${c.symbol.toLowerCase()}@ticker`).join("/")
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${streams}`)
    wsRef.current = ws
    ws.onmessage = (ev) => {
      const d = JSON.parse(ev.data)
      setCoins(prev => ({
        ...prev,
        [d.s]: {
          ...prev[d.s],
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

  const toggleSort = (field: typeof sort) => {
    if (sort === field) setSortDir(d => d === "asc" ? "desc" : "asc")
    else { setSort(field); setSortDir("desc") }
  }

  const displayed = Object.values(coins)
    .filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.ticker.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const va = a[sort], vb = b[sort]
      return sortDir === "desc" ? vb - va : va - vb
    })

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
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
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <TrendingUp className="h-3.5 w-3.5" />
          {displayed.length} pairs
        </div>
      </div>

      <div className="rounded-2xl border border-border/60 overflow-hidden" style={{background: "hsl(222, 47%, 13%)"}}>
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
              <th className="w-8"></th>
            </tr>
          </thead>
          <tbody>
            {displayed.map((coin) => {
              const isUp = coin.change >= 0
              return (
                <tr
                  key={coin.symbol}
                  onClick={() => router.push(`/markets/${coin.ticker.toLowerCase()}`)}
                  className="border-b border-border/30 hover:bg-blue-600/5 transition-colors cursor-pointer group"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-blue-600/20 border border-blue-500/20 flex items-center justify-center text-xs font-bold text-blue-300">
                        {coin.ticker.charAt(0)}
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{coin.ticker}</p>
                        <p className="text-xs text-muted-foreground">{coin.name}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-right font-mono text-sm font-medium">
                    ${coin.price > 0 ? formatPrice(coin.price) : "–"}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <span className={`inline-flex items-center gap-0.5 text-sm font-semibold ${isUp ? "text-green-400" : "text-red-400"}`}>
                      {isUp ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                      {Math.abs(coin.change).toFixed(2)}%
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right text-sm text-muted-foreground font-mono">
                    {coin.high > 0 ? "$" + formatPrice(coin.high) : "–"}
                  </td>
                  <td className="px-5 py-4 text-right text-sm text-muted-foreground font-mono">
                    {coin.low > 0 ? "$" + formatPrice(coin.low) : "–"}
                  </td>
                  <td className="px-5 py-4 text-right text-sm text-muted-foreground">
                    {coin.volume > 0 ? `$${coin.volume.toFixed(1)}M` : "–"}
                  </td>
                  <td className="px-2 py-4">
                    <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-blue-400 transition-colors" />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
