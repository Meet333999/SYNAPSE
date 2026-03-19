"use client"

import { useState, useEffect, useRef } from "react"
import { Bell, Plus, Trash2, ArrowUpRight, ArrowDownRight, Loader2, Volume2 } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { db } from "@/lib/firebase"
import { collection, addDoc, deleteDoc, doc, onSnapshot, serverTimestamp } from "firebase/firestore"

interface PriceAlert {
  id: string
  symbol: string
  targetPrice: number
  direction: "above" | "below"
  triggered: boolean
  createdAt: any
}

const COINS = ["BTC", "ETH", "SOL", "BNB", "ADA", "XRP", "DOGE", "DOT", "AVAX", "LINK", "LTC", "MATIC"]

export function PriceAlerts() {
  const { user } = useAuth()
  const [alerts, setAlerts] = useState<PriceAlert[]>([])
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ symbol: "BTC", targetPrice: "", direction: "above" as "above" | "below" })
  const [saving, setSaving] = useState(false)
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [triggered, setTriggered] = useState<string[]>([])

  // Listen to alerts from Firestore
  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(collection(db, "users", user.uid, "alerts"), (snap) => {
      setAlerts(snap.docs.map(d => ({ id: d.id, ...d.data() } as PriceAlert)))
    })
    return unsub
  }, [user])

  // WebSocket for price monitoring
  useEffect(() => {
    const streams = COINS.map(c => `${c.toLowerCase()}usdt@ticker`).join("/")
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${streams}`)
    ws.onmessage = (ev) => {
      const d = JSON.parse(ev.data)
      const sym = d.s.replace("USDT", "")
      const price = parseFloat(d.c)
      setPrices(prev => ({ ...prev, [sym]: price }))
    }
    return () => ws.close()
  }, [])

  // Check alerts against prices
  useEffect(() => {
    alerts.forEach(alert => {
      if (alert.triggered || triggered.includes(alert.id)) return
      const currentPrice = prices[alert.symbol]
      if (!currentPrice) return
      const isTriggered =
        (alert.direction === "above" && currentPrice >= alert.targetPrice) ||
        (alert.direction === "below" && currentPrice <= alert.targetPrice)
      if (isTriggered) {
        setTriggered(prev => [...prev, alert.id])
        // Browser notification
        if (typeof window !== "undefined" && "Notification" in window) {
          Notification.requestPermission().then(perm => {
            if (perm === "granted") {
              new Notification(`🔔 SYNAPSE Price Alert`, {
                body: `${alert.symbol} is now ${alert.direction === "above" ? "above" : "below"} $${alert.targetPrice.toLocaleString()} — Currently $${currentPrice.toLocaleString()}`,
                icon: "/favicon.ico"
              })
            }
          })
        }
      }
    })
  }, [prices, alerts, triggered])

  const handleSave = async () => {
    if (!user || !form.targetPrice) return
    setSaving(true)
    await addDoc(collection(db, "users", user.uid, "alerts"), {
      symbol: form.symbol,
      targetPrice: parseFloat(form.targetPrice),
      direction: form.direction,
      triggered: false,
      createdAt: serverTimestamp(),
    })
    setSaving(false)
    setShowAdd(false)
    setForm({ symbol: "BTC", targetPrice: "", direction: "above" })
  }

  const handleDelete = async (id: string) => {
    if (!user) return
    await deleteDoc(doc(db, "users", user.uid, "alerts", id))
  }

  return (
    <div className="rounded-2xl border border-border/60 overflow-hidden" style={{ background: "hsl(222, 47%, 13%)" }}>
      <div className="flex items-center justify-between p-5 border-b border-border/60">
        <h3 className="font-semibold text-sm flex items-center gap-2">
          <Bell className="h-4 w-4 text-blue-400" /> Price Alerts
          <span className="text-xs text-muted-foreground font-normal">({alerts.length})</span>
        </h3>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors">
          <Plus className="h-3 w-3" /> New Alert
        </button>
      </div>

      {/* Add Form */}
      {showAdd && (
        <div className="p-4 border-b border-border/60 bg-blue-600/5">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-[10px] text-muted-foreground font-medium">Coin</label>
              <select value={form.symbol} onChange={e => setForm(p => ({ ...p, symbol: e.target.value }))} className="mt-1 w-full px-2.5 py-2 rounded-lg bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-2 focus:ring-primary/50">
                {COINS.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground font-medium">Target Price ($)</label>
              <input type="number" step="any" value={form.targetPrice} onChange={e => setForm(p => ({ ...p, targetPrice: e.target.value }))} placeholder="70000" className="mt-1 w-full px-2.5 py-2 rounded-lg bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-2 focus:ring-primary/50" />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground font-medium">Direction</label>
              <select value={form.direction} onChange={e => setForm(p => ({ ...p, direction: e.target.value as "above" | "below" }))} className="mt-1 w-full px-2.5 py-2 rounded-lg bg-secondary/50 border border-border text-xs focus:outline-none focus:ring-2 focus:ring-primary/50">
                <option value="above">Goes Above ↑</option>
                <option value="below">Goes Below ↓</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={() => setShowAdd(false)} className="px-3 py-1.5 rounded-lg text-xs border border-border hover:bg-secondary/80 transition-colors">Cancel</button>
            <button onClick={handleSave} disabled={saving || !form.targetPrice} className="px-4 py-1.5 rounded-lg text-xs bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-1.5">
              {saving && <Loader2 className="h-3 w-3 animate-spin" />} Set Alert
            </button>
          </div>
        </div>
      )}

      {/* Alerts List */}
      <div className="max-h-[300px] overflow-y-auto">
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2 text-center">
            <Volume2 className="h-6 w-6 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">No price alerts set. Add one to get notified!</p>
          </div>
        ) : (
          <div className="divide-y divide-border/30">
            {alerts.map(alert => {
              const currentPrice = prices[alert.symbol]
              const isTriggeredNow = triggered.includes(alert.id)
              return (
                <div key={alert.id} className={`flex items-center justify-between px-5 py-3 transition-colors ${isTriggeredNow ? "bg-green-500/5" : "hover:bg-white/2"}`}>
                  <div className="flex items-center gap-3">
                    <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${alert.direction === "above" ? "bg-green-500/15 text-green-400 border border-green-500/30" : "bg-red-500/15 text-red-400 border border-red-500/30"}`}>
                      {alert.direction === "above" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold">{alert.symbol}</p>
                        {isTriggeredNow && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-green-500/15 text-green-400 border border-green-500/30 font-bold">TRIGGERED ✓</span>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Alert when {alert.direction === "above" ? "above" : "below"}{" "}
                        <span className="text-foreground font-medium">${alert.targetPrice.toLocaleString()}</span>
                        {currentPrice && <span className="ml-1.5">• Now ${currentPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>}
                      </p>
                    </div>
                  </div>
                  <button onClick={() => handleDelete(alert.id)} className="p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors">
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
