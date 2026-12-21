import { useEffect, useRef, useState, useCallback } from "react"
import { db } from "@/lib/firebase"
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
} from "firebase/firestore"
import { useAuth } from "@/context/AuthContext"

export type AlertSeverity = "info" | "warning" | "danger"

export interface NotificationAlert {
  id: string
  type: "price_drop" | "concentration" | "volatility"
  message: string
  severity: AlertSeverity
  timestamp: Date
  symbol?: string
  read: boolean
}

interface CoinPrice {
  symbol: string
  price: number
  prevPrice: number
  change: number
  volume?: number
}

const ALERT_COOLDOWN_MS = 5 * 60 * 1000

export function useNotifications() {
  const { user } = useAuth()
  const [alerts, setAlerts] = useState<NotificationAlert[]>([])
  const lastAlertTimeRef = useRef<Record<string, number>>({})
  const priceHistoryRef = useRef<Record<string, number[]>>({})

  useEffect(() => {
    if (!user?.uid) {
      queueMicrotask(() => setAlerts([]))
      return
    }
    const q = query(
      collection(db, "users", user.uid, "notifications"),
      orderBy("timestamp", "desc"),
      limit(50)
    )
    const unsub = onSnapshot(
      q,
      (snap) => {
        setAlerts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationAlert, "id" | "timestamp">),
            timestamp: d.data().timestamp?.toDate?.() ?? new Date(),
          }))
        )
      },
      (err) => console.error("notifications snapshot error:", err)
    )
    return unsub
  }, [user?.uid])

  const addAlert = useCallback(
    async (alert: Omit<NotificationAlert, "id" | "timestamp" | "read">) => {
      if (!user) return
      const now = Date.now()
      const key = `${alert.type}_${alert.symbol || "global"}`
      if (lastAlertTimeRef.current[key] && now - lastAlertTimeRef.current[key] < ALERT_COOLDOWN_MS) {
        return
      }
      lastAlertTimeRef.current[key] = now

      try {
        await addDoc(collection(db, "users", user.uid, "notifications"), {
          ...alert,
          read: false,
          timestamp: serverTimestamp(),
        })
      } catch (err) {
        console.error("Failed to save notification:", err)
        setAlerts((prev) =>
          [
            {
              ...alert,
              id: `local_${now}`,
              timestamp: new Date(),
              read: false,
            },
            ...prev,
          ].slice(0, 50)
        )
      }
    },
    [user]
  )

  const checkPriceAlerts = useCallback(
    (updates: CoinPrice[]) => {
      for (const { symbol, price, change } of updates) {
        const hist = priceHistoryRef.current[symbol] || []
        priceHistoryRef.current[symbol] = [...hist.slice(-19), price]

        if (change <= -10) {
          void addAlert({
            type: "price_drop",
            severity: "danger",
            symbol,
            message: `${symbol} dropped ${Math.abs(change).toFixed(1)}% in 24h`,
          })
        } else if (change <= -5) {
          void addAlert({
            type: "price_drop",
            severity: "warning",
            symbol,
            message: `${symbol} dropped ${Math.abs(change).toFixed(1)}% in 24h`,
          })
        }

        if (hist.length >= 5) {
          const mean = hist.reduce((a, b) => a + b, 0) / hist.length
          const stdDev = Math.sqrt(hist.reduce((a, b) => a + (b - mean) ** 2, 0) / hist.length)
          const volatilityPct = (stdDev / Math.max(mean, 1e-9)) * 100
          if (volatilityPct > 3) {
            void addAlert({
              type: "volatility",
              severity: "warning",
              symbol,
              message: `Elevated intraday swing on ${symbol} (${volatilityPct.toFixed(1)}%)`,
            })
          }
        }
      }
    },
    [addAlert]
  )

  const checkConcentrationAlert = useCallback(
    (holdings: Array<{ symbol: string; value: number }>) => {
      const total = holdings.reduce((s, h) => s + h.value, 0)
      if (total === 0) return
      for (const h of holdings) {
        const pct = (h.value / total) * 100
        if (pct > 50) {
          void addAlert({
            type: "concentration",
            severity: "warning",
            symbol: h.symbol,
            message: `${h.symbol} represents ${pct.toFixed(0)}% of your portfolio`,
          })
        }
      }
    },
    [addAlert]
  )

  const markAllRead = useCallback(async () => {
    if (!user) {
      setAlerts((prev) => prev.map((a) => ({ ...a, read: true })))
      return
    }
    const unread = alerts.filter((a) => !a.read)
    await Promise.all(
      unread.map((a) =>
        updateDoc(doc(db, "users", user.uid, "notifications", a.id), { read: true }).catch(
          (err) => console.error("markRead error:", err)
        )
      )
    )
  }, [alerts, user])

  const dismissAlert = useCallback(
    async (id: string) => {
      if (!user || id.startsWith("local_")) {
        setAlerts((prev) => prev.filter((a) => a.id !== id))
        return
      }
      await deleteDoc(doc(db, "users", user.uid, "notifications", id)).catch((err) =>
        console.error("dismissAlert error:", err)
      )
    },
    [user]
  )

  const clearAll = useCallback(async () => {
    if (!user) {
      setAlerts([])
      return
    }
    await Promise.all(
      alerts.map((a) =>
        deleteDoc(doc(db, "users", user.uid, "notifications", a.id)).catch(() => null)
      )
    )
  }, [alerts, user])

  const unreadCount = alerts.filter((a) => !a.read).length

  return {
    alerts,
    unreadCount,
    checkPriceAlerts,
    checkConcentrationAlert,
    markAllRead,
    dismissAlert,
    clearAll,
  }
}
