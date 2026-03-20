"use client"

import { useState, useEffect, useRef } from "react"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import { Sun, Moon, Search, X, TrendingUp, TrendingDown, Menu } from "lucide-react"
import { NotificationBell, ToastContainer } from "@/components/notification-panel"
import { type NotificationAlert } from "@/hooks/useNotifications"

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
  { symbol: "UNIUSDT", name: "Uniswap", ticker: "UNI" },
  { symbol: "AAVEUSDT", name: "Aave", ticker: "AAVE" },
  { symbol: "ATOMUSDT", name: "Cosmos", ticker: "ATOM" },
]

interface HeaderProps {
  title: string
  onMenuClick?: () => void
  notifications?: {
    alerts: NotificationAlert[]
    unreadCount: number
    onMarkAllRead: () => void
    onDismiss: (id: string) => void
    onClearAll: () => void
  }
}

export function Header({ title, onMenuClick, notifications }: HeaderProps) {
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<typeof ALL_COINS>([])
  const [prices, setPrices] = useState<Record<string, { price: number; change: number }>>({})
  const inputRef = useRef<HTMLInputElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)

  // Keyboard shortcut ⌘K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        setSearchOpen(true)
      }
      if (e.key === "Escape") {
        setSearchOpen(false)
        setQuery("")
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])

  // Focus input when search opens
  useEffect(() => {
    if (searchOpen) setTimeout(() => inputRef.current?.focus(), 50)
  }, [searchOpen])

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setSearchOpen(false)
        setQuery("")
      }
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [])

  // Filter results
  useEffect(() => {
    if (!query.trim()) { setResults(ALL_COINS.slice(0, 6)); return }
    const q = query.toLowerCase()
    setResults(ALL_COINS.filter(c =>
      c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q)
    ).slice(0, 8))
  }, [query])

  // Fetch prices for shown results
  useEffect(() => {
    if (!searchOpen) return
    const fetchPrices = async () => {
      try {
        const res = await fetch("https://api.binance.com/api/v3/ticker/24hr")
        const data = await res.json()
        const map: Record<string, { price: number; change: number }> = {}
        data.forEach((t: any) => {
          map[t.symbol] = { price: parseFloat(t.lastPrice), change: parseFloat(t.priceChangePercent) }
        })
        setPrices(map)
      } catch { /* fail silently */ }
    }
    fetchPrices()
  }, [searchOpen])

  const formatPrice = (n: number) => {
    if (n < 1) return "$" + n.toFixed(4)
    return "$" + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }

  return (
    <>
      {/* Toast Notifications */}
      {notifications && (
        <ToastContainer alerts={notifications.alerts} onDismiss={notifications.onDismiss} />
      )}
      <header className="sticky top-0 z-30 h-16 flex items-center justify-between px-4 md:px-6 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="flex items-center gap-3">
          {/* Hamburger - mobile only */}
          <button
            onClick={onMenuClick}
            className="md:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-semibold text-foreground truncate">{title}</h1>
        </div>

        <div className="flex items-center gap-2">
          {/* Search trigger */}
          <button
            onClick={() => setSearchOpen(true)}
            className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary/60 border border-border text-sm text-muted-foreground w-52 hover:border-blue-500/40 hover:bg-secondary transition-all cursor-text"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="text-xs flex-1 text-left">Search coins...</span>
            <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-muted border border-border">⌘K</kbd>
          </button>

          {/* Mobile search button */}
          <button onClick={() => setSearchOpen(true)} className="md:hidden p-2 rounded-lg hover:bg-secondary/80 text-muted-foreground hover:text-foreground transition-colors">
            <Search className="h-4 w-4" />
          </button>

          {/* Theme toggle */}
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="p-2 rounded-lg hover:bg-secondary/80 text-muted-foreground hover:text-foreground transition-colors"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Notification Bell */}
          {notifications ? (
            <NotificationBell
              alerts={notifications.alerts}
              unreadCount={notifications.unreadCount}
              onMarkAllRead={notifications.onMarkAllRead}
              onDismiss={notifications.onDismiss}
              onClearAll={notifications.onClearAll}
            />
          ) : null}
        </div>
      </header>

      {/* Search Overlay */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/60 backdrop-blur-sm">
          <div ref={wrapperRef} className="w-full max-w-lg mx-4 rounded-2xl border border-border/60 shadow-2xl overflow-hidden" style={{ background: "hsl(222, 47%, 12%)" }}>
            {/* Input */}
            <div className="flex items-center gap-3 px-5 py-4 border-b border-border/60">
              <Search className="h-5 w-5 text-muted-foreground shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search coins by name or symbol..."
                className="flex-1 bg-transparent text-foreground text-sm placeholder:text-muted-foreground focus:outline-none"
              />
              <button onClick={() => { setSearchOpen(false); setQuery("") }} className="p-1 rounded-md hover:bg-secondary/80 text-muted-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Results */}
            <div className="max-h-[400px] overflow-y-auto">
              {results.length === 0 ? (
                <div className="px-5 py-8 text-center text-sm text-muted-foreground">
                  No coins found matching &quot;{query}&quot;
                </div>
              ) : (
                <div className="py-2">
                  <p className="px-5 py-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    {query ? "Results" : "Popular Coins"}
                  </p>
                  {results.map((coin) => {
                    const p = prices[coin.symbol]
                    const isUp = p ? p.change >= 0 : true
                    return (
                      <button
                        key={coin.symbol}
                        onClick={() => { setSearchOpen(false); setQuery(""); router.push(`/markets?highlight=${coin.ticker}`) }}
                        className="w-full flex items-center gap-3 px-5 py-3 hover:bg-white/5 transition-colors text-left"
                      >
                        <div className="h-8 w-8 rounded-full bg-blue-600/20 border border-blue-500/20 flex items-center justify-center text-xs font-bold text-blue-300">
                          {coin.ticker.charAt(0)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold">{coin.ticker}</p>
                          <p className="text-xs text-muted-foreground">{coin.name}</p>
                        </div>
                        {p && (
                          <div className="text-right">
                            <p className="text-sm font-mono">{formatPrice(p.price)}</p>
                            <p className={`text-xs flex items-center justify-end gap-0.5 ${isUp ? "text-green-400" : "text-red-400"}`}>
                              {isUp ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                              {Math.abs(p.change).toFixed(2)}%
                            </p>
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Footer hint */}
            <div className="px-5 py-2.5 border-t border-border/60 flex items-center gap-3 text-[10px] text-muted-foreground">
              <span>↑↓ Navigate</span>
              <span>↵ Open</span>
              <span>ESC Close</span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
