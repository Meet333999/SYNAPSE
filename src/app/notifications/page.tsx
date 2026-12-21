"use client"

import { Bell, Check, Trash2, X, TrendingDown, AlertTriangle, BarChart2 } from "lucide-react"
import { useNotifications, type AlertSeverity, type NotificationAlert } from "@/hooks/useNotifications"
import { PriceAlerts } from "@/components/price-alerts"
import { cn } from "@/lib/utils"

function AlertIcon({ type }: { type: NotificationAlert["type"] }) {
  if (type === "price_drop") return <TrendingDown className="h-4 w-4" />
  if (type === "concentration") return <AlertTriangle className="h-4 w-4" />
  return <BarChart2 className="h-4 w-4" />
}

function severityCls(severity: AlertSeverity) {
  if (severity === "danger") return "border-rose-500/30 bg-rose-500/8 text-rose-500"
  if (severity === "warning") return "border-amber-500/30 bg-amber-500/8 text-amber-500"
  return "border-blue-500/30 bg-blue-500/8 text-blue-500"
}

export default function NotificationsPage() {
  const { alerts, unreadCount, markAllRead, dismissAlert, clearAll } = useNotifications()

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-muted-foreground" />
            <h2 className="font-semibold text-sm">System &amp; Risk Alerts</h2>
            {unreadCount > 0 && (
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500">
                {unreadCount} unread
              </span>
            )}
          </div>
          {alerts.length > 0 && (
            <div className="flex gap-2">
              <button
                onClick={markAllRead}
                className="px-3 py-1.5 rounded-full border border-border text-xs font-medium hover:bg-secondary flex items-center gap-1"
              >
                <Check className="h-3.5 w-3.5" /> Mark all read
              </button>
              <button
                onClick={clearAll}
                className="px-3 py-1.5 rounded-full border border-rose-500/30 text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center gap-1"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear all
              </button>
            </div>
          )}
        </div>

        <div className="p-4 space-y-2">
          {alerts.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <Bell className="h-8 w-8 mx-auto text-muted-foreground/40" />
              <p className="text-sm font-semibold">No alerts recorded</p>
              <p className="text-xs text-muted-foreground">
                Live volatility, drawdown, and portfolio concentration warnings appear here.
              </p>
            </div>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className={cn(
                  "flex items-start gap-3 p-3.5 rounded-2xl border transition-opacity",
                  severityCls(alert.severity),
                  alert.read && "opacity-65"
                )}
              >
                <div className="mt-0.5 shrink-0">
                  <AlertIcon type={alert.type} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-foreground">{alert.message}</p>
                  <p className="text-[11px] font-mono text-muted-foreground mt-1">
                    {alert.timestamp.toLocaleString()}
                  </p>
                </div>
                <button
                  onClick={() => dismissAlert(alert.id)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Dismiss alert"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-5">
        <PriceAlerts />
      </div>
    </div>
  )
}
