"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Sparkles, Check, X } from "lucide-react"
import { Sidebar, MOBILE_DOCK_ITEMS } from "@/components/sidebar"
import { Header } from "@/components/header"
import { useNotifications } from "@/hooks/useNotifications"
import { useMarketData } from "@/context/MarketDataContext"
import { useAuth } from "@/context/AuthContext"
import { EXPERIENCE_LEVEL_OPTIONS } from "@/lib/experience"
import { cn } from "@/lib/utils"

const PAGE_META: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: "Overview",
    subtitle: "Live market telemetry, portfolio summary & regime signals",
  },
  "/markets": {
    title: "Market Overview",
    subtitle: "Real-time Binance spot pairs, breadth & liquidity",
  },
  "/watchlist": {
    title: "Watchlist",
    subtitle: "Tracked cryptocurrencies & Gemini portfolio intelligence",
  },
  "/forecast": {
    title: "Forecasting Studio",
    subtitle: "Amazon Chronos-2 & Chronos-3 · PELT Regimes · Backtesting",
  },
  "/portfolio": {
    title: "Portfolio",
    subtitle: "Holdings, unrealized P&L, AI risk review & planner",
  },
  "/compare": {
    title: "Asset Comparison",
    subtitle: "Side-by-side market metrics & dual-model forecast deltas",
  },
  "/news": {
    title: "Market News",
    subtitle: "Curated demonstration research & industry briefings",
  },
  "/chat": {
    title: "AI Assistant",
    subtitle: "Gemini-powered quantitative market analyst",
  },
  "/notifications": {
    title: "Notifications",
    subtitle: "Price volatility, drawdown & concentration alerts",
  },
  "/settings": {
    title: "Settings",
    subtitle: "Profile, appearance, alert preferences & 2FA status",
  },
}

function getPageMeta(pathname: string) {
  if (PAGE_META[pathname]) return PAGE_META[pathname]
  if (pathname.startsWith("/markets/")) {
    const sym = pathname.split("/")[2]?.toUpperCase() || "Asset"
    return {
      title: `${sym} Profile`,
      subtitle: "Live ticker, historical structure, Chronos forecast & Gemini insight",
    }
  }
  if (pathname.startsWith("/news/")) {
    return {
      title: "Research Brief",
      subtitle: "Sample demonstration article — offline dataset",
    }
  }
  return { title: "SYNAPSE 2.0", subtitle: "Crypto Intelligence Platform" }
}

const SIDEBAR_STORAGE_KEY = "synapse2_sidebar_collapsed"

/**
 * Isolated alert watcher so AppShell, Sidebar & Header never re-render on live price ticks.
 */
function MarketAlertWatcher({
  checkPriceAlerts,
}: {
  checkPriceAlerts: ReturnType<typeof useNotifications>["checkPriceAlerts"]
}) {
  const { tickers } = useMarketData()
  const tickersRef = useRef(tickers)

  useEffect(() => {
    tickersRef.current = tickers
  }, [tickers])

  useEffect(() => {
    const timer = setInterval(() => {
      const list = Object.values(tickersRef.current)
      if (list.length === 0) return
      checkPriceAlerts(
        list.map((t) => ({
          symbol: t.ticker,
          price: t.price,
          prevPrice: t.open || t.price,
          change: t.changePct,
          volume: t.quoteVolume,
        }))
      )
    }, 10_000)
    return () => clearInterval(timer)
  }, [checkPriceAlerts])

  return null
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isPublicChrome = pathname.startsWith("/auth") || pathname === "/landing"
  const { experienceLevel, updateExperienceLevel } = useAuth()

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileLevelOpen, setMobileLevelOpen] = useState(false)
  const mobileLevelRef = useRef<HTMLDivElement>(null)

  const {
    alerts,
    unreadCount,
    checkPriceAlerts,
    markAllRead,
    dismissAlert,
    clearAll,
  } = useNotifications()

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY)
        if (saved === "true") setCollapsed(true)
      } catch {
        // ignore
      }
    })
  }, [])

  useEffect(() => {
    if (!mobileLevelOpen) return
    const onDown = (e: MouseEvent) => {
      if (mobileLevelRef.current && !mobileLevelRef.current.contains(e.target as Node)) {
        setMobileLevelOpen(false)
      }
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [mobileLevelOpen])

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  if (isPublicChrome) return <>{children}</>

  const meta = getPageMeta(pathname)

  return (
    <div className="flex min-h-screen bg-background">
      <MarketAlertWatcher checkPriceAlerts={checkPriceAlerts} />

      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        unreadCount={unreadCount}
      />

      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 transition-[margin] duration-200 ease-out pb-20 md:pb-0",
          collapsed ? "md:ml-[74px]" : "md:ml-[252px]"
        )}
      >
        <Header
          title={meta.title}
          subtitle={meta.subtitle}
          onMenuClick={() => setSidebarOpen(true)}
          notifications={{
            alerts,
            unreadCount,
            onMarkAllRead: markAllRead,
            onDismiss: dismissAlert,
            onClearAll: clearAll,
          }}
        />

        <main className="flex-1 px-4 py-5 md:px-7 md:py-6 max-w-[1440px] w-full mx-auto animate-page-in">
          {children}
        </main>
      </div>

      {/* Mobile Floating Quick Dock + AI Response Category Picker */}
      <div ref={mobileLevelRef} className="md:hidden">
        {mobileLevelOpen && (
          <div className="fixed bottom-[76px] left-3 right-3 z-50 rounded-2xl border border-border bg-popover/95 backdrop-blur-md p-3 shadow-2xl animate-scale-in">
            <div className="flex items-center justify-between px-1 pb-2 border-b border-border/70 mb-2">
              <div>
                <p className="type-card-label text-foreground">AI Response Category</p>
                <p className="text-[11px] text-muted-foreground">
                  Tailors all Gemini outputs in a single request
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileLevelOpen(false)}
                aria-label="Close AI response selector"
                className="p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              {EXPERIENCE_LEVEL_OPTIONS.map((opt) => {
                const active = experienceLevel === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      void updateExperienceLevel(opt.value)
                      setMobileLevelOpen(false)
                    }}
                    className={cn(
                      "w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-start justify-between gap-2.5",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary/50 hover:bg-secondary text-foreground"
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold">{opt.label}</span>
                        <span
                          className={cn(
                            "text-[10px] font-data px-1.5 py-0.5 rounded-full",
                            active
                              ? "bg-background/20 text-primary-foreground"
                              : "bg-card text-muted-foreground"
                          )}
                        >
                          {opt.badge}
                        </span>
                      </div>
                      <p
                        className={cn(
                          "text-[11px] leading-snug mt-0.5",
                          active ? "text-primary-foreground/85" : "text-muted-foreground"
                        )}
                      >
                        {opt.description}
                      </p>
                    </div>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <nav
          aria-label="Mobile quick navigation"
          className="fixed bottom-3 left-3 right-3 z-40 rounded-full border border-border bg-card/95 backdrop-blur-md shadow-xl px-1.5 py-1.5 flex items-center justify-between gap-0.5"
        >
          {MOBILE_DOCK_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 rounded-full text-[10px] font-semibold transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.name}</span>
              </Link>
            )
          })}

          <button
            type="button"
            onClick={() => setMobileLevelOpen((o) => !o)}
            aria-expanded={mobileLevelOpen}
            aria-label="AI Response Category"
            className={cn(
              "flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 rounded-full text-[10px] font-semibold transition-colors",
              mobileLevelOpen
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Sparkles
              className={cn(
                "h-4 w-4 shrink-0",
                mobileLevelOpen ? "text-primary-foreground" : "text-cyan-400"
              )}
            />
            <span className="truncate">AI Level</span>
          </button>
        </nav>
      </div>
    </div>
  )
}
