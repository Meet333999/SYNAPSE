"use client"

import { useState, useEffect } from "react"
import { ExternalLink, RefreshCw, Newspaper, Clock, Globe, Loader2, AlertCircle } from "lucide-react"
import { fetchNewsAction, NewsItem } from "@/app/actions"

function CategoryBadge({ cat }: { cat: string }) {
  return <span className="px-2 py-0.5 rounded-full text-xs bg-blue-500/10 text-blue-400 border border-blue-500/20">{cat}</span>
}

export default function NewsPage() {
  const [news, setNews] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const timeLabel = (publishedAt: string) => {
    try {
      const d = new Date(publishedAt)
      if (Number.isNaN(d.getTime())) return publishedAt
      return d.toLocaleString()
    } catch {
      return publishedAt
    }
  }

  const loadNews = async (isRefresh: boolean) => {
    try {
      const items = await fetchNewsAction()
      setNews(items)
    } catch {
      setNews([])
    } finally {
      if (isRefresh) {
        setRefreshing(false)
      } else {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    loadNews(false)
  }, [])

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadNews(true)
  }

  const featured = news[0]
  const rest = news.slice(1)

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Newspaper className="h-5 w-5 text-blue-400" />
          <span className="text-sm text-muted-foreground">
            Live news · {loading ? "Loading..." : `${news.length} articles`}
          </span>
        </div>
        <button onClick={handleRefresh} disabled={refreshing} className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs border border-border hover:bg-secondary/80 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>


      {/* Loading state */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
          <span className="text-sm text-muted-foreground">Fetching latest crypto news…</span>
        </div>
      )}

      {/* Empty state (should rarely happen now with fallback) */}
      {!loading && news.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
          <Newspaper className="h-10 w-10 opacity-40" />
          <p className="text-sm">No news articles available right now.</p>
          <button onClick={handleRefresh} className="text-xs text-blue-400 hover:text-blue-300 transition-colors">Try refreshing</button>
        </div>
      )}

      {/* Featured */}
      {!loading && featured && (
        <div className="rounded-2xl border border-blue-500/30 overflow-hidden relative bg-blue-500/5 dark:bg-blue-900/10">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-blue-600 to-purple-600" />
          <div className="p-6 md:p-8">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xs font-bold text-blue-400 border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 rounded-full">FEATURED STORY</span>
              <CategoryBadge cat={featured.category} />
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-foreground leading-tight mb-3">
              {featured.title}
            </h2>
            {featured.description && (
              <p className="text-sm text-muted-foreground mb-4 leading-relaxed max-w-3xl">
                {featured.description}
              </p>
            )}
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><Globe className="h-3 w-3" />{featured.source}</span>
              <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{timeLabel(featured.publishedAt)}</span>
            </div>
            <a href={featured.url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 transition-colors font-medium">
              Read full article <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* News List */}
      {!loading && rest.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Latest News</h3>
          {rest.map((item) => (
            <div key={item.url + item.title} className="rounded-2xl border border-border/60 p-5 hover:border-border transition-colors group bg-card">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CategoryBadge cat={item.category} />
                  </div>
                  <h3 className="font-semibold text-foreground group-hover:text-blue-300 transition-colors leading-snug">{item.title}</h3>
                  {item.description && (
                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{item.description}</p>
                  )}
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Globe className="h-3 w-3" />{item.source}</span>
                    <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{timeLabel(item.publishedAt)}</span>
                  </div>
                </div>
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="shrink-0 p-2 rounded-lg text-muted-foreground hover:text-blue-400 hover:bg-blue-500/10 transition-colors">
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
