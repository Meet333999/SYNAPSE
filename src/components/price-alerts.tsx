"use client"

import { useState, useEffect } from "react"
import { Bell, Plus, Trash2, ArrowUpRight, ArrowDownRight, Loader2, Volume2 } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { db } from "@/lib/firebase"
import { collection, addDoc, deleteDoc, doc, onSnapshot, serverTimestamp } from "firebase/firestore"
import { useMarketData, SUPPORTED_COIN_LIST } from "@/context/MarketDataContext"

interface PriceAlert {
  id: string
  symbol: string
  targetPrice: number
  direction: "above" | "below"
  triggered: boolean
  createdAt: unknown
}

export function PriceAlerts() {
  const { user } = useAuth()
  const { getTicker } = useMarketData()
  const [alerts, setAlerts] = useState<PriceAlert[]>([])
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({
    symbol: "BTC",
    targetPrice: "",
    direction: "above" as "above" | "below",
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [triggered, setTriggered] = useState<string[]>([])

  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(
      collection(db, "users", user.uid, "alerts"),
      (snap) => {
        setAlerts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PriceAlert)))
      },
      () => {
        setError("Unable to load price alerts from Firestore.")
      }
    )
    return unsub
  }, [user])

  useEffect(() => {
    alerts.forEach((alert) => {
      if (alert.triggered || triggered.includes(alert.id)) return
      const currentPrice = getTicker(alert.symbol)?.price
      if (!currentPrice) return
      const isTriggered =
        (alert.direction === "above" && currentPrice >= alert.targetPrice) ||
        (alert.direction === "below" && currentPrice <= alert.targetPrice)
      if (isTriggered) {
        setTriggered((prev) => [...prev, alert.id])
        if (typeof window !== "undefined" && "Notification" in window) {
          Notification.requestPermission().then((perm) => {
            if (perm === "granted") {
              new Notification("SYNAPSE Price Alert", {
                body: `${alert.symbol} is now ${alert.direction} $${alert.targetPrice.toLocaleString()} (Current: $${currentPrice.toLocaleString()})`,
                icon: "/favicon.ico",
              })
            }
          })
        }
      }
    })
  }, [alerts, getTicker, triggered])

  const handleSave = async () => {
    if (!user || !form.targetPrice) return
    setSaving(true)
    setError("")
    try {
      await addDoc(collection(db, "users", user.uid, "alerts"), {
        symbol: form.symbol,
        targetPrice: parseFloat(form.targetPrice),
        direction: form.direction,
        triggered: false,
        createdAt: serverTimestamp(),
      })
      setShowAdd(false)
      setForm({ symbol: "BTC", targetPrice: "", direction: "above" })
    } catch {
      setError("Failed to save alert to Firestore.")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!user) return
    try {
      await deleteDoc(doc(db, "users", user.uid, "alerts", id))
    } catch {
      setError("Failed to delete alert.")
    }
  }

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div>
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <Bell className="h-4 w-4 text-muted-foreground" />
            Price Alerts
            <span className="text-xs font-mono text-muted-foreground font-normal">
              ({alerts.length})
            </span>
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Real-time threshold triggers via live stream
          </p>
        </div>
        <button
          onClick={() => setShowAdd((s) => !s)}
          className="btn-ink flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
        >
          <Plus className="h-3.5 w-3.5" /> New Alert
        </button>
      </div>

      {error && (
        <div className="px-5 py-2 text-xs text-rose-500 bg-rose-500/10 border-b border-rose-500/20">
          {error}
        </div>
      )}

      {showAdd && (
        <div className="p-4 border-b border-border bg-secondary/40 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="text-[11px] text-muted-foreground font-medium">Asset</label>
              <select
                value={form.symbol}
                onChange={(e) => setForm((p) => ({ ...p, symbol: e.target.value }))}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-card border border-border text-xs focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {SUPPORTED_COIN_LIST.slice(0, 12).map((c) => (
                  <option key={c.ticker} value={c.ticker}>
                    {c.ticker} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground font-medium">
                Target Price ($)
              </label>
              <input
                type="number"
                step="any"
                value={form.targetPrice}
                onChange={(e) => setForm((p) => ({ ...p, targetPrice: e.target.value }))}
                placeholder="95000"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-card border border-border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground font-medium">Condition</label>
              <select
                value={form.direction}
                onChange={(e) =>
                  setForm((p) => ({ ...p, direction: e.target.value as "above" | "below" }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl bg-card border border-border text-xs focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="above">Crosses Above ↑</option>
                <option value="below">Crosses Below ↓</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowAdd(false)}
              className="px-3.5 py-1.5 rounded-full text-xs border border-border hover:bg-secondary transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !form.targetPrice}
              className="btn-ink px-4 py-1.5 text-xs disabled:opacity-50 flex items-center gap-1.5"
            >
              {saving && <Loader2 className="h-3 w-3 animate-spin" />}
              Save Alert
            </button>
          </div>
        </div>
      )}

      <div className="max-h-[220px] overflow-y-auto">
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 gap-2 text-center px-4">
            <Volume2 className="h-5 w-5 text-muted-foreground/60" />
            <p className="text-xs text-muted-foreground">
              No active price alerts. Add a target threshold above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/70">
            {alerts.map((alert) => {
              const currentPrice = getTicker(alert.symbol)?.price
              const isTriggeredNow = triggered.includes(alert.id)
              return (
                <div
                  key={alert.id}
                  className="flex items-center justify-between px-5 py-3 hover:bg-secondary/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border ${
                        alert.direction === "above"
                          ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/25"
                          : "bg-rose-500/10 text-rose-500 border-rose-500/25"
                      }`}
                    >
                      {alert.direction === "above" ? (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{alert.symbol}</span>
                        {isTriggeredNow && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-bold">
                            TRIGGERED
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {alert.direction === "above" ? "≥" : "≤"}{" "}
                        <span className="font-mono font-medium text-foreground">
                          ${alert.targetPrice.toLocaleString()}
                        </span>
                        {currentPrice ? (
                          <span className="ml-2 font-mono">
                            · Now ${currentPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(alert.id)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                    aria-label="Delete alert"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
