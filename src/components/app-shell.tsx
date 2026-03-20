"use client"

import { useState } from "react"
import { usePathname } from "next/navigation"
import { Sidebar } from "@/components/sidebar"
import { Header } from "@/components/header"
import { useNotifications } from "@/hooks/useNotifications"

const PAGE_TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/portfolio": "Portfolio",
  "/markets": "Markets",
  "/compare": "Coin Comparison",
  "/news": "News Radar",
  "/chat": "AI Assistant",
  "/settings": "Settings",
}

function getTitle(pathname: string) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname]
  if (pathname.startsWith("/markets/")) return "Coin Profile"
  return "SYNAPSE"
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isAuthRoute = pathname.startsWith("/auth") || pathname === "/landing"
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { alerts, unreadCount, markAllRead, dismissAlert, clearAll } = useNotifications()

  if (isAuthRoute) return <>{children}</>

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Main content — push right on md+ for fixed sidebar */}
      <div className="flex-1 flex flex-col min-w-0 md:ml-[260px]">
        <Header
          title={getTitle(pathname)}
          onMenuClick={() => setSidebarOpen(true)}
          notifications={{
            alerts,
            unreadCount,
            onMarkAllRead: markAllRead,
            onDismiss: dismissAlert,
            onClearAll: clearAll,
          }}
        />
        <main className="flex-1 p-4 md:p-6 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
