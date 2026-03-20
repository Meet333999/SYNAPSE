"use client"

import { useState, useEffect } from "react"
import { Bell, X, Check, AlertTriangle, TrendingDown, BarChart2, Trash2 } from "lucide-react"
import { type NotificationAlert, type AlertSeverity } from "@/hooks/useNotifications"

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
  if (severity === "danger") return "border-red-500/30 bg-red-500/8 text-red-400"
  if (severity === "warning") return "border-yellow-500/30 bg-yellow-500/8 text-yellow-400"
  return "border-blue-500/30 bg-blue-500/8 text-blue-400"
}

// ── Toast Component ───────────────────────────────────────────────────────────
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
      className={`flex items-start gap-3 p-3 rounded-xl border shadow-xl text-xs max-w-[320px] animate-in slide-in-from-right ${severityStyle(alert.severity)}`}
    >
      <div className="flex-shrink-0 mt-0.5">
        <AlertIcon type={alert.type} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium leading-snug">{alert.message}</p>
        <p className="text-muted-foreground mt-0.5 opacity-70">
          {alert.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
      <button onClick={() => onDismiss(alert.id)} className="flex-shrink-0 opacity-60 hover:opacity-100 transition-opacity">
        <X className="h-3 w-3" />
      </button>
    </div>
  )
}

// ── Toast Container (Portal) ──────────────────────────────────────────────────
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
    <div className="fixed bottom-4 right-4 z-[200] flex flex-col gap-2">
      {recent.map((alert) => (
        <ToastNotification key={alert.id} alert={alert} onDismiss={onDismiss} />
      ))}
    </div>
  )
}

// ── Notification Bell + Slide Panel ──────────────────────────────────────────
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
        className="relative p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
        title="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-red-500 text-[9px] font-bold text-white flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className="absolute right-0 top-full mt-2 z-50 w-[340px] rounded-2xl border border-border/60 shadow-2xl overflow-hidden"
            style={{ background: "hsl(222, 47%, 11%)" }}
          >
            {/* Panel Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-blue-400" />
                <h4 className="font-semibold text-sm">Alerts</h4>
                {alerts.length > 0 && (
                  <span className="text-xs text-muted-foreground">({alerts.length})</span>
                )}
              </div>
              <div className="flex gap-1">
                {alerts.length > 0 && (
                  <>
                    <button
                      onClick={onMarkAllRead}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
                      title="Mark all read"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={onClearAll}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      title="Clear all"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Alert List */}
            <div className="max-h-[400px] overflow-y-auto">
              {alerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-center">
                  <Bell className="h-8 w-8 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No alerts yet</p>
                  <p className="text-xs text-muted-foreground/60">Market alerts will appear here</p>
                </div>
              ) : (
                <div className="p-2 space-y-1">
                  {alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`flex items-start gap-2.5 p-3 rounded-xl border ${severityStyle(alert.severity)} ${!alert.read ? "opacity-100" : "opacity-60"}`}
                    >
                      <div className="flex-shrink-0 mt-0.5">
                        <AlertIcon type={alert.type} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium leading-snug">{alert.message}</p>
                        <p className="text-[10px] mt-0.5 opacity-70">
                          {alert.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                      <button
                        onClick={() => onDismiss(alert.id)}
                        className="flex-shrink-0 opacity-50 hover:opacity-100 transition-opacity"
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
