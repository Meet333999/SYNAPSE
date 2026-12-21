"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import { Search, Clock, ArrowRight, Newspaper, Info } from "lucide-react"
import {
  NEWS_CATEGORIES,
  getFeaturedNews,
  filterNewsArticles,
  type NewsArticle,
} from "@/data/news"
import { cn } from "@/lib/utils"

function formatPublished(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

const ACCENT_MAP: Record<NewsArticle["accentTone"], string> = {
  amber: "from-amber-500/15 to-transparent border-amber-500/25",
  blue: "from-blue-500/15 to-transparent border-blue-500/25",
  emerald: "from-emerald-500/15 to-transparent border-emerald-500/25",
  violet: "from-violet-500/15 to-transparent border-violet-500/25",
  slate: "from-slate-500/15 to-transparent border-border",
}

export default function NewsPage() {
  const [category, setCategory] = useState<string>("All")
  const [search, setSearch] = useState("")

  const featured = useMemo(() => getFeaturedNews(), [])
  const filtered = useMemo(() => filterNewsArticles(category, search), [category, search])
  const feed = filtered.filter((a) => (category === "All" && !search.trim() ? a.slug !== featured.slug : true))

  return (
    <div className="space-y-6">
      {/* Sample Dataset Disclosure */}
      <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Info className="h-4 w-4 text-foreground shrink-0" />
          <span>
            <strong className="text-foreground">Sample Demonstration Dataset:</strong> Curated offline editorial briefings for interface demonstration — not live external news feeds.
          </span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-secondary text-muted-foreground">
          Offline · Demo Content
        </span>
      </div>

      {/* Search & Category Filters */}
      <div className="surface-card p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search articles, topics, tags, or authors…"
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <p className="text-xs font-mono text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "article" : "articles"}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {NEWS_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border",
                category === cat
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary/50 text-muted-foreground border-border hover:text-foreground"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Featured Story (shown on default All + empty search) */}
      {category === "All" && !search.trim() && (
        <Link
          href={`/news/${featured.slug}`}
          className={cn(
            "block surface-hero p-6 md:p-8 hover:opacity-95 transition-opacity"
          )}
        >
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/15">
              Featured Brief
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10">
              {featured.category}
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-white/20">
              Sample Content
            </span>
          </div>

          <h2 className="text-xl md:text-3xl font-bold tracking-tight leading-snug max-w-3xl">
            {featured.title}
          </h2>
          <p className="text-sm opacity-80 mt-3 max-w-3xl leading-relaxed">
            {featured.summary}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-4 mt-6 pt-5 border-t border-white/15 text-xs">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-white/15 flex items-center justify-center font-bold text-[11px]">
                {featured.author.initials}
              </div>
              <div>
                <p className="font-semibold">{featured.author.name}</p>
                <p className="text-[11px] opacity-70">{featured.author.role}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 font-mono text-[11px] opacity-80">
              <span>{formatPublished(featured.publishedAt)}</span>
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {featured.readingTimeMinutes} min read
              </span>
              <span className="inline-flex items-center gap-1 font-sans font-semibold opacity-100">
                Read Brief <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        </Link>
      )}

      {/* Article Grid */}
      {feed.length === 0 ? (
        <div className="surface-card p-14 text-center space-y-2">
          <Newspaper className="h-7 w-7 mx-auto text-muted-foreground/60" />
          <p className="text-sm font-semibold">No matching articles</p>
          <p className="text-xs text-muted-foreground">Try clearing your search or selecting All categories.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {feed.map((article) => (
            <Link
              key={article.slug}
              href={`/news/${article.slug}`}
              className="surface-card surface-card-interactive flex flex-col justify-between overflow-hidden"
            >
              <div>
                <div className={cn("h-20 px-5 py-3 bg-gradient-to-br border-b flex items-center justify-between", ACCENT_MAP[article.accentTone])}>
                  <span className="text-[11px] font-mono font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-card/90 border border-border text-foreground">
                    {article.category}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    DEMO BRIEF
                  </span>
                </div>

                <div className="p-5 space-y-2.5">
                  <h3 className="font-bold text-base leading-snug text-foreground line-clamp-2">
                    {article.title}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                    {article.summary}
                  </p>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-border/70 flex items-center justify-between text-[11px] text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="h-6 w-6 rounded-full bg-secondary flex items-center justify-center text-[10px] font-bold text-foreground">
                    {article.author.initials}
                  </span>
                  <span className="font-medium text-foreground truncate max-w-[110px]">
                    {article.author.name}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 font-mono">
                  <span>{formatPublished(article.publishedAt)}</span>
                  <span>· {article.readingTimeMinutes}m</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
