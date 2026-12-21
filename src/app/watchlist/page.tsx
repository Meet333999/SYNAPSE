"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Star, Plus, X, Sparkles, Loader2, ArrowUpRight, ArrowDownRight } from "lucide-react"
import { AiAnalysisPanel } from "@/components/ai/AiAnalysisPanel"
import { CardGridSkeleton } from "@/components/skeletons"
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
import { analyzePortfolioAction } from "@/app/actions"
import { Sparkline } from "@/components/sparkline"
import { cn } from "@/lib/utils"

function fmtPrice(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "—"
  if (n < 1) return "$" + n.toFixed(4)
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function WatchlistPage() {
  const { user, experienceLevel } = useAuth()
  const { tickers } = useMarketData()
  const [watchlist, setWatchlist] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [insight, setInsight] = useState("")

  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(collection(db, "users", user.uid, "watchlist"), (snap) => {
      setWatchlist(snap.docs.map((d) => d.data().symbol as string))
      setLoading(false)
    })
    return unsub
  }, [user])

  const addCoin = async (symbol: string) => {
    if (!user || watchlist.includes(symbol)) return
    await addDoc(collection(db, "users", user.uid, "watchlist"), {
      symbol,
      createdAt: serverTimestamp(),
    })
  }

  const removeCoin = async (symbol: string) => {
    if (!user) return
    const q = query(collection(db, "users", user.uid, "watchlist"), where("symbol", "==", symbol))
    const snap = await getDocs(q)
    snap.docs.forEach((d) => deleteDoc(doc(db, "users", user.uid, "watchlist", d.id)))
  }

  const runAnalysis = async () => {
    if (watchlist.length === 0) return
    setAnalyzing(true)
    const data = watchlist.map((sym) => {
      const c = tickers[sym]
      return c
        ? { symbol: sym, name: c.name, price: c.price, change24h: `${c.changePct.toFixed(2)}%`, high: c.high, low: c.low }
        : { symbol: sym }
    })
    const res = await analyzePortfolioAction(
      { type: "watchlist_analysis", coins: data },
      experienceLevel
    )
    setInsight(res)
    setAnalyzing(false)
  }

  const available = SUPPORTED_COIN_LIST.filter((c) => !watchlist.includes(c.symbol))

  return (
    <div className="space-y-6">
      <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
            Tracked Watchlist
            <span className="text-xs font-mono text-muted-foreground font-normal">
              ({watchlist.length} assets)
            </span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Persisted in Cloud Firestore with real-time Binance pricing and Gemini analysis
          </p>
        </div>

        <button
          onClick={runAnalysis}
          disabled={analyzing || watchlist.length === 0}
          data-loading={analyzing}
          className="btn-gemini-glow h-9 px-4 text-xs disabled:opacity-50"
        >
          <span className="btn-gemini-glow-inner">
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Analyze Watchlist with Gemini
          </span>
        </button>
      </div>

      {insight && (
        <AiAnalysisPanel
          title="Gemini Watchlist Brief"
          subtitle="Cross-asset momentum & correlation overview across tracked symbols"
          badge={`${watchlist.length} Assets`}
          audienceLevel={experienceLevel}
          markdown={insight}
          onClose={() => setInsight("")}
        />
      )}

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : watchlist.length === 0 ? (
        <div className="surface-card p-12 text-center text-sm text-muted-foreground">
          No coins in your watchlist yet. Add assets below.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {watchlist.map((sym) => {
            const live = tickers[sym]
            const ticker = sym.replace("USDT", "")
            const isUp = (live?.changePct ?? 0) >= 0
            return (
              <div key={sym} className="surface-card surface-card-interactive p-5 relative">
                <button
                  onClick={() => removeCoin(sym)}
                  className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                  aria-label={`Remove ${ticker}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <div className="flex items-center gap-3 mb-4">
                  <div className="h-10 w-10 rounded-full bg-secondary border border-border flex items-center justify-center font-bold">
                    {live?.icon || ticker[0]}
                  </div>
                  <div>
                    <Link
                      href={`/markets/${ticker.toLowerCase()}`}
                      className="font-bold text-sm hover:underline"
                    >
                      {ticker}
                    </Link>
                    <p className="text-xs text-muted-foreground">{live?.name || sym}</p>
                  </div>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <div className="tabular-nums">
                    <p className="text-xl font-mono font-bold">{live ? fmtPrice(live.price) : "—"}</p>
                    {live && (
                      <p
                        className={cn(
                          "text-xs font-mono flex items-center gap-0.5 mt-0.5",
                          isUp ? "text-emerald-500" : "text-rose-500"
                        )}
                      >
                        {isUp ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                        {Math.abs(live.changePct).toFixed(2)}%
                      </p>
                    )}
                  </div>
                  <Sparkline
                    data={live?.history?.length ? live.history : []}
                    color={isUp ? "#10b981" : "#f43f5e"}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {available.length > 0 && (
        <div className="surface-card p-5 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            Add Cryptocurrencies
          </p>
          <div className="flex flex-wrap gap-2">
            {available.map((c) => (
              <button
                key={c.symbol}
                onClick={() => addCoin(c.symbol)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border border-border bg-secondary/40 hover:bg-secondary transition-colors"
              >
                <span>{c.icon}</span>
                <span>{c.ticker}</span>
                <Plus className="h-3 w-3" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
