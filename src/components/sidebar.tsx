"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  LayoutDashboard,
  TrendingUp,
  Star,
  Activity,
  Briefcase,
  GitCompareArrows,
  Newspaper,
  MessageSquare,
  Bell,
  Settings,
  Zap,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/context/AuthContext"
import { useMarketConnection } from "@/context/MarketDataContext"

interface NavItem {
  name: string
  href: string
  icon: React.ElementType
  badge?: string
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "OVERVIEW",
    items: [{ name: "Dashboard", href: "/", icon: LayoutDashboard }],
  },
  {
    label: "MARKETS",
    items: [
      { name: "Market Overview", href: "/markets", icon: TrendingUp },
      { name: "Watchlist", href: "/watchlist", icon: Star },
    ],
  },
  {
    label: "ANALYTICS",
    items: [
      { name: "Forecasting", href: "/forecast", icon: Activity, badge: "2.0" },
      { name: "Portfolio", href: "/portfolio", icon: Briefcase },
      { name: "Compare", href: "/compare", icon: GitCompareArrows },
      { name: "News", href: "/news", icon: Newspaper },
    ],
  },
  {
    label: "INTELLIGENCE",
    items: [{ name: "AI Assistant", href: "/chat", icon: MessageSquare, badge: "AI" }],
  },
  {
    label: "SYSTEM",
    items: [
      { name: "Notifications", href: "/notifications", icon: Bell },
      { name: "Settings", href: "/settings", icon: Settings },
    ],
  },
]

export const MOBILE_DOCK_ITEMS: NavItem[] = [
  { name: "Home", href: "/", icon: LayoutDashboard },
  { name: "Markets", href: "/markets", icon: TrendingUp },
  { name: "Forecast", href: "/forecast", icon: Activity },
  { name: "Portfolio", href: "/portfolio", icon: Briefcase },
  { name: "AI Chat", href: "/chat", icon: MessageSquare },
]

interface SidebarProps {
  open?: boolean
  onClose?: () => void
  collapsed?: boolean
  onToggleCollapse?: () => void
  unreadCount?: number
}

export function Sidebar({
  open,
  onClose,
  collapsed = false,
  onToggleCollapse,
  unreadCount = 0,
}: SidebarProps) {
  const pathname = usePathname()
  const { user, logOut } = useAuth()
  const { connected, connectionMode } = useMarketConnection()
  const router = useRouter()

  const handleLogout = async () => {
    await logOut()
    router.push("/auth/login")
  }

  const initials = user?.displayName
    ? user.displayName
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : user?.email?.[0]?.toUpperCase() ?? "U"

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/"
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const renderNavContent = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed

    return (
      <div
        className={cn(
          "flex h-full flex-col border-r border-border bg-card transition-[width] duration-200 ease-out select-none",
          isCompact ? "w-[74px]" : "w-[252px]"
        )}
      >
        {/* Top Brand Lockup */}
        <div
          className={cn(
            "flex h-[68px] items-center border-b border-border/80 px-4",
            isCompact ? "justify-center" : "justify-between"
          )}
        >
          <Link
            href="/"
            onClick={onClose}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
              <Zap className="h-4 w-4" />
            </div>
            {!isCompact && (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-base tracking-tight text-foreground">
                    SYNAPSE
                  </span>
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground">
                    2.0
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground truncate -mt-0.5">
                  Crypto Intelligence
                </p>
              </div>
            )}
          </Link>

          {isMobileDrawer && onClose ? (
            <button
              onClick={onClose}
              aria-label="Close navigation"
              className="p-2 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            !isCompact &&
            onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {/* Expand button when collapsed */}
        {isCompact && onToggleCollapse && (
          <div className="flex justify-center pt-3">
            <button
              onClick={onToggleCollapse}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Live Feed Status Strip */}
        {!isCompact && (
          <div className="px-3.5 pt-3 pb-1">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-secondary/55 border border-border/70">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    connected ? "bg-emerald-500 live-dot" : "bg-amber-500"
                  )}
                />
                <span className="text-[11px] font-medium text-foreground">
                  {connectionMode === "fastapi-ws"
                    ? "Live Stream · Hub"
                    : connectionMode === "binance-ws"
                    ? "Live Stream · Binance"
                    : "Cached Feed"}
                </span>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground uppercase">
                Spot
              </span>
            </div>
          </div>
        )}

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!isCompact && (
                <p className="type-card-label px-2.5 pb-1.5">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isRouteActive(item.href)
                  const showCount = item.href === "/notifications" && unreadCount > 0
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      title={isCompact ? item.name : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-150",
                        isCompact && "justify-center px-2",
                        active
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-secondary/75"
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {!isCompact && <span className="flex-1 truncate">{item.name}</span>}
                      {!isCompact && showCount && (
                        <span
                          className={cn(
                            "text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full",
                            active
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-rose-500/15 text-rose-500"
                          )}
                        >
                          {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                      )}
                      {!isCompact && !showCount && item.badge && (
                        <span
                          className={cn(
                            "text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full",
                            active
                              ? "bg-primary-foreground/15 text-primary-foreground"
                              : "bg-secondary text-muted-foreground"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-border/80">
          <div
            className={cn(
              "flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-secondary/60 transition-colors",
              isCompact && "justify-center px-1"
            )}
          >
            <div className="relative shrink-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt="avatar"
                  className="h-8 w-8 rounded-full object-cover border border-border"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-bold text-foreground">
                  {initials}
                </div>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
            </div>

            {!isCompact && (
              <>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {user?.displayName || "SYNAPSE Trader"}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {user?.email}
                  </p>
                </div>
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden md:block fixed left-0 top-0 bottom-0 z-40">
        {renderNavContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={cn(
          "fixed left-0 top-0 bottom-0 z-50 md:hidden transition-transform duration-200 ease-out",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {renderNavContent(true)}
      </aside>
    </>
  )
}
