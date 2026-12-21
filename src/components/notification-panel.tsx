"use client"

import { useState, useEffect } from "react"
import { Bell, X, Check, AlertTriangle, TrendingDown, BarChart2, Trash2 } from "lucide-react"
import { type NotificationAlert, type AlertSeverity } from "@/hooks/useNotifications"
import { cn } from "@/lib/utils"

interface NotificationPanelProps {
  alerts: NotificationAlert[]
  unreadCount: number
  onMarkAllRead: () => void
  onDismiss: (id: string) => void
  onClearAll: () => void
}

function AlertIcon({ type }: { type: NotificationAlert["type"] }) {
  if (type === "price_drop") return <TrendingDown className="h-3.5 w-3.5" />
  if (type === "concentration") return <AlertTriangle className="h-3.5 w-3.5" />
  return <BarChart2 className="h-3.5 w-3.5" />
}

function severityStyle(severity: AlertSeverity) {
  if (severity === "danger") return "border-rose-500/30 bg-rose-500/8 text-rose-500"
  if (severity === "warning") return "border-amber-500/30 bg-amber-500/8 text-amber-500"
  return "border-blue-500/30 bg-blue-500/8 text-blue-500"
}

export function ToastNotification({
  alert,
  onDismiss,
}: {
  alert: NotificationAlert
  onDismiss: (id: string) => void
}) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(alert.id), 6000)
    return () => clearTimeout(t)
  }, [alert.id, onDismiss])

  return (
    <div
      className={cn(
        "flex items-start gap-3 p-3.5 rounded-2xl border bg-popover shadow-xl text-xs max-w-[320px] animate-page-in",
        severityStyle(alert.severity)
      )}
    >
      <div className="shrink-0 mt-0.5">
        <AlertIcon type={alert.type} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium leading-snug text-foreground">{alert.message}</p>
        <p className="text-muted-foreground mt-0.5 font-mono text-[10px]">
          {alert.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
      <button
        onClick={() => onDismiss(alert.id)}
        className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function ToastContainer({
  alerts,
  onDismiss,
}: {
  alerts: NotificationAlert[]
  onDismiss: (id: string) => void
}) {
  const recent = alerts.filter((a) => !a.read).slice(0, 3)
  if (recent.length === 0) return null

  return (
    <div className="fixed bottom-20 md:bottom-4 right-4 z-[200] flex flex-col gap-2">
      {recent.map((alert) => (
        <ToastNotification key={alert.id} alert={alert} onDismiss={onDismiss} />
      ))}
    </div>
  )
}

export function NotificationBell({
  unreadCount,
  alerts,
  onMarkAllRead,
  onDismiss,
  onClearAll,
}: NotificationPanelProps) {
  const [open, setOpen] = useState(false)

  return (
    <div className="relative">
      <button
        onClick={() => {
          setOpen((o) => !o)
          if (!open && unreadCount > 0) onMarkAllRead()
        }}
        className="relative h-10 w-10 flex items-center justify-center rounded-full bg-card border border-border text-muted-foreground hover:text-foreground transition-colors"
        title="Notifications"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-[9px] font-mono font-bold text-white flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 z-50 w-[330px] sm:w-[360px] rounded-2xl border border-border bg-popover shadow-2xl overflow-hidden animate-page-in">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-foreground" />
                <h4 className="font-semibold text-sm">Alerts</h4>
                {alerts.length > 0 && (
                  <span className="text-xs font-mono text-muted-foreground">({alerts.length})</span>
                )}
              </div>
              <div className="flex gap-1">
                {alerts.length > 0 && (
                  <>
                    <button
                      onClick={onMarkAllRead}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                      title="Mark all read"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={onClearAll}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      title="Clear all"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="max-h-[380px] overflow-y-auto">
              {alerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-center px-4">
                  <Bell className="h-7 w-7 text-muted-foreground/40" />
                  <p className="text-sm font-medium text-foreground">All clear</p>
                  <p className="text-xs text-muted-foreground">
                    Drawdown, volatility & concentration alerts appear here.
                  </p>
                </div>
              ) : (
                <div className="p-2 space-y-1.5">
                  {alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={cn(
                        "flex items-start gap-2.5 p-3 rounded-xl border transition-opacity",
                        severityStyle(alert.severity),
                        !alert.read ? "opacity-100" : "opacity-65"
                      )}
                    >
                      <div className="shrink-0 mt-0.5">
                        <AlertIcon type={alert.type} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium leading-snug text-foreground">
                          {alert.message}
                        </p>
                        <p className="text-[10px] font-mono mt-1 text-muted-foreground">
                          {alert.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                      <button
                        onClick={() => onDismiss(alert.id)}
                        className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
