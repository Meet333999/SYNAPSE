"use client"

import { useState, useEffect } from "react"
import { ExternalLink, RefreshCw, Newspaper, Clock, Globe, Loader2 } from "lucide-react"
import { getCryptoSentimentAction } from "@/app/actions"

const MOCK_NEWS = [
  { id: 1, title: "Bitcoin Surges Past $68,000 as Spot ETF Inflows Hit Record High", source: "CoinDesk", time: "35 mins ago", url: "#", category: "Bitcoin" },
  { id: 2, title: "Federal Reserve Signals Rate Cuts May Boost Crypto Market in Q2 2026", source: "Bloomberg Crypto", time: "1h ago", url: "#", category: "Macro" },
  { id: 3, title: "Ethereum Dencun Upgrade Results in 90% Lower Layer-2 Transaction Fees", source: "The Block", time: "2h ago", url: "#", category: "Ethereum" },
  { id: 4, title: "BlackRock's Bitcoin ETF Surpasses $20B AUM in Record Time", source: "Reuters", time: "3h ago", url: "#", category: "ETFs" },
  { id: 5, title: "SEC Approves First Spot SOL ETF Applications, Solana Price Jumps 15%", source: "CoinTelegraph", time: "5h ago", url: "#", category: "Solana" },
  { id: 6, title: "Binance Launches AI-Powered Trading Bot Integration for Retail Investors", source: "Decrypt", time: "6h ago", url: "#", category: "Exchange" },
  { id: 7, title: "DeFi Total Value Locked Surpasses $120 Billion, New 2024 High", source: "DeFiPulse", time: "8h ago", url: "#", category: "DeFi" },
  { id: 8, title: "China's Digital Yuan CBDC Pilot Expands to 30 More Cities", source: "SCMP", time: "12h ago", url: "#", category: "CBDC" },
]

type Sentiment = "BULLISH" | "BEARISH" | "NEUTRAL"

function SentimentBadge({ sentiment }: { sentiment: Sentiment | null }) {
  if (!sentiment) return <div className="h-5 w-16 rounded-full skeleton" />
  const map = {
    BULLISH: "bg-green-500/15 text-green-400 border-green-500/30",
    BEARISH: "bg-red-500/15 text-red-400 border-red-500/30",
    NEUTRAL: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  }
  return <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${map[sentiment]}`}>{sentiment}</span>
}

function CategoryBadge({ cat }: { cat: string }) {
  return <span className="px-2 py-0.5 rounded-full text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20">{cat}</span>
}

export default function NewsPage() {
  const [newsWithSentiment, setNewsWithSentiment] = useState<(typeof MOCK_NEWS[0] & { sentiment: Sentiment | null })[]>(
    MOCK_NEWS.map(n => ({ ...n, sentiment: null }))
  )
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const fetchSentiments = async () => {
    const results = await Promise.all(
      MOCK_NEWS.map(async (item) => {
        const sentiment = await getCryptoSentimentAction(item.title) as Sentiment
        return { ...item, sentiment }
      })
    )
    setNewsWithSentiment(results)
    setLoading(false)
    setRefreshing(false)
  }

  useEffect(() => { fetchSentiments() }, [])

  const handleRefresh = () => {
    setRefreshing(true)
    setNewsWithSentiment(MOCK_NEWS.map(n => ({ ...n, sentiment: null })))
    fetchSentiments()
  }

  const featured = newsWithSentiment[0]
  const rest = newsWithSentiment.slice(1)

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Newspaper className="h-5 w-5 text-blue-400" />
          <span className="text-sm text-muted-foreground">AI-powered sentiment analysis · {MOCK_NEWS.length} articles</span>
        </div>
        <button onClick={handleRefresh} disabled={refreshing} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs border border-border hover:bg-secondary/80 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Featured */}
      <div className="rounded-2xl border border-blue-500/30 overflow-hidden relative" style={{background: "linear-gradient(135deg, hsl(222, 47%, 13%), hsl(222, 47%, 16%))"}}>
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-blue-600 to-purple-600" />
        <div className="p-6 md:p-8">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-xs font-bold text-blue-400 border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 rounded-full">FEATURED STORY</span>
            {featured && <SentimentBadge sentiment={featured.sentiment} />}
            {featured && <CategoryBadge cat={featured.category} />}
          </div>
          <h2 className="text-xl md:text-2xl font-bold text-foreground leading-tight mb-4">{featured?.title}</h2>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Globe className="h-3 w-3" />{featured?.source}</span>
            <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{featured?.time}</span>
          </div>
          <a href={featured?.url} className="mt-4 inline-flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 transition-colors font-medium">
            Read full article <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* News List */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Latest News</h3>
        {rest.map((item) => (
          <div key={item.id} className="rounded-2xl border border-border/60 p-5 hover:border-border transition-colors group" style={{background: "hsl(222, 47%, 13%)"}}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <CategoryBadge cat={item.category} />
                  <SentimentBadge sentiment={item.sentiment} />
                </div>
                <h3 className="font-semibold text-foreground group-hover:text-blue-300 transition-colors leading-snug">{item.title}</h3>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Globe className="h-3 w-3" />{item.source}</span>
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{item.time}</span>
                </div>
              </div>
              <a href={item.url} className="shrink-0 p-2 rounded-lg text-muted-foreground hover:text-blue-400 hover:bg-blue-500/10 transition-colors">
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
