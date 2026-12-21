"use client"

import { useState, useEffect, useRef, useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  Sun,
  Moon,
  Search,
  Menu,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Briefcase,
  MessageSquare,
  Newspaper,
  Settings,
  LogOut,
  Monitor,
  Sparkles,
  ChevronDown,
  Check,
} from "lucide-react"
import { NotificationBell, ToastContainer } from "@/components/notification-panel"
import { type NotificationAlert } from "@/hooks/useNotifications"
import { SUPPORTED_COIN_LIST, useMarketConnection, useMarketData } from "@/context/MarketDataContext"
import { useAuth } from "@/context/AuthContext"
import {
  EXPERIENCE_LEVEL_OPTIONS,
  formatExperienceLabel,
} from "@/lib/experience"
import { cn } from "@/lib/utils"

interface HeaderProps {
  title: string
  subtitle?: string
  onMenuClick?: () => void
  notifications?: {
    alerts: NotificationAlert[]
    unreadCount: number
    onMarkAllRead: () => void
    onDismiss: (id: string) => void
    onClearAll: () => void
  }
}

const QUICK_ROUTES = [
  { label: "Forecasting Studio (Chronos-2 & 3)", href: "/forecast", icon: Activity },
  { label: "Portfolio & Allocation", href: "/portfolio", icon: Briefcase },
  { label: "AI Market Assistant", href: "/chat", icon: MessageSquare },
  { label: "Market Intelligence News", href: "/news", icon: Newspaper },
  { label: "Account Settings", href: "/settings", icon: Settings },
]

function CommandSearchModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const { tickers } = useMarketData()
  const [query, setQuery] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const searchCardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 40)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (searchCardRef.current && !searchCardRef.current.contains(e.target as Node)) {
        onClose()
        setQuery("")
      }
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open, onClose])

  if (!open) return null

  const q = query.trim().toLowerCase()
  const coinResults = SUPPORTED_COIN_LIST.filter((c) =>
    !q ? true : c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q)
  ).slice(0, q ? 8 : 6)

  const routeResults = QUICK_ROUTES.filter((r) =>
    !q ? true : r.label.toLowerCase().includes(q)
  )

  const formatPrice = (n: number) => {
    if (n < 1) return "$" + n.toFixed(4)
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/55 backdrop-blur-xs px-4">
      <div
        ref={searchCardRef}
        className="w-full max-w-lg rounded-2xl border border-border bg-popover shadow-2xl overflow-hidden animate-scale-in"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to coin, forecast, or workspace page…"
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            onClick={() => {
              onClose()
              setQuery("")
            }}
            className="px-2 py-0.5 rounded-md bg-secondary text-[11px] font-mono text-muted-foreground hover:text-foreground"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-2 space-y-3">
          {coinResults.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Cryptocurrencies
              </p>
              <div className="space-y-0.5">
                {coinResults.map((coin) => {
                  const live = tickers[coin.symbol]
                  const isUp = (live?.changePct ?? 0) >= 0
                  return (
                    <button
                      key={coin.symbol}
                      onClick={() => {
                        onClose()
                        setQuery("")
                        router.push(`/markets/${coin.ticker.toLowerCase()}`)
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-secondary/75 transition-colors text-left"
                    >
                      <div className="h-8 w-8 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-bold">
                        {coin.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground">{coin.ticker}</p>
                        <p className="text-xs text-muted-foreground">{coin.name}</p>
                      </div>
                      {live && (
                        <div className="text-right tabular-nums">
                          <p className="text-xs font-mono font-semibold text-foreground">
                            {formatPrice(live.price)}
                          </p>
                          <p
                            className={cn(
                              "text-[11px] font-mono flex items-center justify-end gap-0.5",
                              isUp ? "text-emerald-500" : "text-rose-500"
                            )}
                          >
                            {isUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                            {Math.abs(live.changePct).toFixed(2)}%
                          </p>
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {routeResults.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Go To
              </p>
              <div className="space-y-0.5">
                {routeResults.map((route) => (
                  <button
                    key={route.href}
                    onClick={() => {
                      onClose()
                      setQuery("")
                      router.push(route.href)
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-secondary/75 transition-colors text-left text-xs font-medium text-foreground"
                  >
                    <route.icon className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{route.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {coinResults.length === 0 && q.length >= 2 && (
            <button
              onClick={() => {
                const clean = q.replace(/[^a-z0-9]/gi, "").toLowerCase()
                onClose()
                setQuery("")
                router.push(`/markets/${clean}`)
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-secondary/50 hover:bg-secondary text-xs font-semibold transition-colors"
            >
              <span>Open {q.toUpperCase()} / USDT profile &amp; live price →</span>
            </button>
          )}
          {coinResults.length === 0 && routeResults.length === 0 && q.length < 2 && (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No matches for &ldquo;{query}&rdquo;
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-border bg-secondary/35 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Click to navigate</span>
          <span className="font-mono">⌘K · ESC</span>
        </div>
      </div>
    </div>
  )
}

export function Header({ title, subtitle, onMenuClick, notifications }: HeaderProps) {
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const { user, logOut, experienceLevel, updateExperienceLevel } = useAuth()
  const { connected, connectionMode } = useMarketConnection()

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )
  const [searchOpen, setSearchOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [levelMenuOpen, setLevelMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const levelMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
      if (e.key === "Escape") {
        setSearchOpen(false)
        setUserMenuOpen(false)
        setLevelMenuOpen(false)
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
      if (levelMenuRef.current && !levelMenuRef.current.contains(e.target as Node)) {
        setLevelMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [])

  const initials = user?.displayName
    ? user.displayName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : user?.email?.[0]?.toUpperCase() ?? "U"

  return (
    <>
      {notifications && (
        <ToastContainer alerts={notifications.alerts} onDismiss={notifications.onDismiss} />
      )}

      <header className="sticky top-0 z-30 h-[68px] flex items-center justify-between px-4 md:px-7 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onMenuClick}
            className="md:hidden p-2 rounded-full border border-border bg-card text-foreground hover:bg-secondary transition-colors"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="type-page-title truncate">
                {title}
              </h1>
              <span
                className={cn(
                  "hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border",
                  connected
                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-500"
                    : "border-amber-500/25 bg-amber-500/10 text-amber-500"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    connected ? "bg-emerald-500 live-dot" : "bg-amber-500"
                  )}
                />
                {connectionMode === "fastapi-ws"
                  ? "FastAPI Live"
                  : connectionMode === "binance-ws"
                  ? "Binance Live"
                  : "Cached"}
              </span>
            </div>
            {subtitle && (
              <p className="hidden sm:block text-xs text-muted-foreground truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Utility Cluster */}
        <div className="flex items-center gap-2">
          {/* Command Palette Trigger */}
          <button
            onClick={() => setSearchOpen(true)}
            className="hidden sm:flex items-center gap-2.5 h-10 px-3.5 rounded-full bg-card border border-border text-xs text-muted-foreground hover:text-foreground hover:border-muted-foreground/50 transition-all cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search…</span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-secondary border border-border/80 text-foreground/80">
              ⌘K
            </kbd>
          </button>

          <button
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
            className="sm:hidden h-10 w-10 flex items-center justify-center rounded-full bg-card border border-border text-muted-foreground hover:text-foreground transition-colors"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Desktop AI Response Category Switcher */}
          <div className="relative hidden md:block" ref={levelMenuRef}>
            <button
              type="button"
              onClick={() => setLevelMenuOpen((o) => !o)}
              aria-expanded={levelMenuOpen}
              aria-label="AI Response Category"
              className="flex items-center gap-2 h-10 px-3.5 rounded-full bg-card border border-border text-xs font-medium text-foreground hover:border-muted-foreground/50 transition-all cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="hidden lg:inline text-muted-foreground">AI:</span>
              <span className="font-semibold">{formatExperienceLabel(experienceLevel)}</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-muted-foreground transition-transform duration-150",
                  levelMenuOpen && "rotate-180"
                )}
              />
            </button>

            {levelMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl border border-border bg-popover p-2 shadow-2xl z-50 animate-scale-in">
                <div className="px-3 py-2 border-b border-border/70 mb-1.5">
                  <p className="type-card-label text-muted-foreground">AI Response Category</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Tailors Gemini explanations cleanly in one request
                  </p>
                </div>
                <div className="space-y-1">
                  {EXPERIENCE_LEVEL_OPTIONS.map((opt) => {
                    const active = experienceLevel === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          void updateExperienceLevel(opt.value)
                          setLevelMenuOpen(false)
                        }}
                        className={cn(
                          "w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-start justify-between gap-2.5",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-secondary text-foreground"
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
                                  : "bg-secondary text-muted-foreground"
                              )}
                            >
                              {opt.badge}
                            </span>
                          </div>
                          <p
                            className={cn(
                              "text-[11px] leading-snug mt-1",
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
          </div>

          {/* Theme Switch */}
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label="Toggle color theme"
            className="h-10 w-10 flex items-center justify-center rounded-full bg-card border border-border text-muted-foreground hover:text-foreground transition-colors"
          >
            {mounted ? (
              theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>

          {/* Notification Bell */}
          {notifications && (
            <NotificationBell
              alerts={notifications.alerts}
              unreadCount={notifications.unreadCount}
              onMarkAllRead={notifications.onMarkAllRead}
              onDismiss={notifications.onDismiss}
              onClearAll={notifications.onClearAll}
            />
          )}

          {/* Account Menu */}
          <div className="relative" ref={userMenuRef}>
            <button
              onClick={() => setUserMenuOpen((o) => !o)}
              aria-label="Account menu"
              className="relative h-10 w-10 rounded-full border border-border bg-card flex items-center justify-center text-xs font-bold text-foreground hover:border-muted-foreground/50 transition-colors overflow-hidden"
            >
              {user?.photoURL ? (
                <img src={user.photoURL} alt="User" className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl border border-border bg-popover p-2 shadow-2xl z-50">
                <div className="px-3 py-2 border-b border-border/70 mb-1.5">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {user?.displayName || "SYNAPSE User"}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
                </div>

                <div className="px-2 py-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Appearance
                  </p>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-secondary/70">
                    {[
                      { id: "light", label: "Light", icon: Sun },
                      { id: "dark", label: "Dark", icon: Moon },
                      { id: "system", label: "Auto", icon: Monitor },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setTheme(opt.id)}
                        className={cn(
                          "flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium transition-colors",
                          theme === opt.id
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <opt.icon className="h-3 w-3" />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-1 pt-1 border-t border-border/70 space-y-0.5">
                  <Link
                    href="/settings"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-secondary transition-colors"
                  >
                    <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                    Settings & Security
                  </Link>
                  <button
                    onClick={async () => {
                      setUserMenuOpen(false)
                      await logOut()
                      router.push("/auth/login")
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <CommandSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  )
}
