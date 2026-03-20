"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard, Briefcase, MessageSquare, Newspaper, Settings,
  Zap, LogOut, ChevronRight, TrendingUp, GitCompareArrows, X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/context/AuthContext"
import { useRouter } from "next/navigation"

const navigation = [
  { name: "Dashboard",  href: "/",         icon: LayoutDashboard, badge: null },
  { name: "Portfolio",  href: "/portfolio", icon: Briefcase,       badge: null },
  { name: "Markets",    href: "/markets",   icon: TrendingUp,      badge: null },
  { name: "Compare",    href: "/compare",   icon: GitCompareArrows,badge: null },
  { name: "News",       href: "/news",      icon: Newspaper,       badge: "Live" },
  { name: "AI Chat",    href: "/chat",      icon: MessageSquare,   badge: "AI" },
  { name: "Settings",   href: "/settings",  icon: Settings,        badge: null },
]

interface SidebarProps {
  open?: boolean
  onClose?: () => void
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname()
  const { user, logOut } = useAuth()
  const router = useRouter()

  const handleLogout = async () => {
    await logOut()
    router.push("/auth/login")
  }

  const initials = user?.displayName
    ? user.displayName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : user?.email?.[0].toUpperCase() ?? "U"

  const sidebarContent = (
    <div
      className="flex h-screen flex-col border-r border-border/60"
      style={{ background: "hsl(222, 47%, 10%)", width: "260px" }}
    >
      {/* Logo */}
      <div className="flex h-16 items-center justify-between px-6 border-b border-border/60">
        <Link href="/" className="flex items-center gap-3" onClick={onClose}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 shadow-lg shadow-blue-600/20">
            <Zap className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="font-bold text-lg gradient-text">SYNAPSE</span>
            <p className="text-[10px] text-muted-foreground -mt-1">Crypto Intelligence</p>
          </div>
        </Link>
        {/* Mobile close button */}
        {onClose && (
          <button onClick={onClose} className="md:hidden p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Live Marker */}
      <div className="px-4 py-3">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-500/10 border border-green-500/20">
          <span className="live-dot h-2 w-2 rounded-full bg-green-500" />
          <span className="text-xs text-green-400 font-medium">Live Market Data</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        {navigation.map((item) => {
          const active = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={cn(
                "sidebar-link flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all group",
                active
                  ? "active bg-blue-600/15 text-blue-400 border border-blue-500/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-white/5"
              )}
            >
              <item.icon className={cn("h-4 w-4 shrink-0", active ? "text-blue-400" : "text-muted-foreground group-hover:text-foreground")} />
              <span className="flex-1">{item.name}</span>
              {item.badge && (
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.5 rounded-full",
                  item.badge === "Live" ? "bg-green-500/20 text-green-400" :
                  item.badge === "AI"   ? "bg-purple-500/20 text-purple-400" : ""
                )}>
                  {item.badge}
                </span>
              )}
              {active && <ChevronRight className="h-3 w-3 text-blue-400 shrink-0" />}
            </Link>
          )
        })}
      </nav>

      {/* User Profile */}
      <div className="p-3 border-t border-border/60">
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors group">
          {user?.photoURL ? (
            <img src={user.photoURL} alt="avatar" className="h-8 w-8 rounded-full object-cover ring-2 ring-blue-500/30" />
          ) : (
            <div className="h-8 w-8 rounded-full bg-blue-600/30 border border-blue-500/50 flex items-center justify-center text-xs font-bold text-blue-300">
              {initials}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-foreground truncate">{user?.displayName || "User"}</p>
            <p className="text-[10px] text-muted-foreground truncate">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="text-muted-foreground hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop: fixed sidebar */}
      <div className="hidden md:block fixed left-0 top-0 bottom-0 z-40" style={{ width: "var(--sidebar-width)" }}>
        {sidebarContent}
      </div>

      {/* Mobile: slide-in drawer */}
      <>
        {/* Backdrop */}
        {open && (
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
            onClick={onClose}
          />
        )}
        {/* Drawer */}
        <div
          className={cn(
            "fixed left-0 top-0 bottom-0 z-50 md:hidden transition-transform duration-300 ease-in-out",
            open ? "translate-x-0" : "-translate-x-full"
          )}
        >
          {sidebarContent}
        </div>
      </>
    </>
  )
}
