"use client"

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from "react"

export interface LiveTicker {
  symbol: string
  ticker: string
  name: string
  icon: string
  price: number
  changePct: number
  high: number
  low: number
  open: number
  volume: number
  quoteVolume: number
  updatedAt: string
  history: number[]
}

export const SUPPORTED_COIN_LIST = [
  { symbol: "BTCUSDT", ticker: "BTC", name: "Bitcoin", icon: "₿", primary: true },
  { symbol: "ETHUSDT", ticker: "ETH", name: "Ethereum", icon: "Ξ", primary: true },
  { symbol: "BNBUSDT", ticker: "BNB", name: "BNB", icon: "B", primary: true },
  { symbol: "SOLUSDT", ticker: "SOL", name: "Solana", icon: "◎", primary: true },
  { symbol: "XRPUSDT", ticker: "XRP", name: "XRP", icon: "✕", primary: true },
  { symbol: "DOGEUSDT", ticker: "DOGE", name: "Dogecoin", icon: "Ð", primary: true },
  { symbol: "ADAUSDT", ticker: "ADA", name: "Cardano", icon: "₳", primary: true },
  { symbol: "AVAXUSDT", ticker: "AVAX", name: "Avalanche", icon: "▲", primary: true },
  { symbol: "DOTUSDT", ticker: "DOT", name: "Polkadot", icon: "●", primary: false },
  { symbol: "MATICUSDT", ticker: "MATIC", name: "Polygon", icon: "⬡", primary: false },
  { symbol: "LINKUSDT", ticker: "LINK", name: "Chainlink", icon: "◈", primary: false },
  { symbol: "LTCUSDT", ticker: "LTC", name: "Litecoin", icon: "Ł", primary: false },
  { symbol: "UNIUSDT", ticker: "UNI", name: "Uniswap", icon: "U", primary: false },
  { symbol: "AAVEUSDT", ticker: "AAVE", name: "Aave", icon: "A", primary: false },
  { symbol: "ATOMUSDT", ticker: "ATOM", name: "Cosmos", icon: "⚛", primary: false },
] as const

const COIN_META_MAP = new Map<string, { ticker: string; name: string; icon: string }>(
  SUPPORTED_COIN_LIST.map((c) => [c.symbol, { ticker: c.ticker, name: c.name, icon: c.icon }])
)

const STORAGE_CACHE_KEY = "synapse2_last_tickers_v1"
const FLUSH_INTERVAL_MS = 1500
const STORAGE_SAVE_INTERVAL_MS = 15_000
const MAX_HISTORY_LEN = 20

export type ConnectionMode = "fastapi-ws" | "binance-ws" | "cached" | "connecting"

interface MarketConnectionContextValue {
  connectionMode: ConnectionMode
  connected: boolean
}

interface MarketDataContextValue {
  tickers: Record<string, LiveTicker>
  connectionMode: ConnectionMode
  connected: boolean
  lastUpdatedAt: string | null
  getTicker: (symbolOrTicker: string) => LiveTicker | undefined
  refreshRestSnapshot: () => Promise<void>
}

const MarketConnectionContext = createContext<MarketConnectionContextValue>({
  connectionMode: "connecting",
  connected: false,
})

const MarketDataContext = createContext<MarketDataContextValue>({
  tickers: {},
  connectionMode: "connecting",
  connected: false,
  lastUpdatedAt: null,
  getTicker: () => undefined,
  refreshRestSnapshot: async () => {},
})

/** Lightweight hook for components that only need connection status (e.g. Sidebar, Header) */
export const useMarketConnection = () => useContext(MarketConnectionContext)

/** Full market tickers hook — updates at throttled 1.5s cadence */
export const useMarketData = () => useContext(MarketDataContext)

function buildBackendWsUrl(): string | null {
  const configured = (process.env.NEXT_PUBLIC_BACKEND_URL || "").trim()
  if (configured) {
    return (
      configured.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:").replace(/\/+$/, "") +
      "/ws/market"
    )
  }
  // Never probe localhost from deployed browsers; fall straight through to Binance WS
  if (
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
  ) {
    return "ws://127.0.0.1:8000/ws/market"
  }
  return null
}

export function MarketDataProvider({ children }: { children: React.ReactNode }) {
  const [tickers, setTickers] = useState<Record<string, LiveTicker>>({})
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>("connecting")
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null)

  const historyRef = useRef<Record<string, number[]>>({})
  const pendingRef = useRef<Record<string, LiveTicker>>({})
  const latestTickersRef = useRef<Record<string, LiveTicker>>({})
  const mountedRef = useRef(true)

  const stageTicker = useCallback(
    (raw: {
      symbol: string
      price: number
      changePct: number
      high: number
      low: number
      open: number
      volume: number
      quoteVolume: number
      updatedAt?: string
    }) => {
      const sym = raw.symbol.toUpperCase()
      const meta = COIN_META_MAP.get(sym)
      if (!meta || !Number.isFinite(raw.price) || raw.price <= 0) return

      const prevHist = historyRef.current[sym] || []
      const nextHist =
        prevHist[prevHist.length - 1] === raw.price
          ? prevHist
          : [...prevHist.slice(-(MAX_HISTORY_LEN - 1)), raw.price]
      historyRef.current[sym] = nextHist

      const item: LiveTicker = {
        symbol: sym,
        ticker: meta.ticker,
        name: meta.name,
        icon: meta.icon,
        price: raw.price,
        changePct: raw.changePct,
        high: raw.high,
        low: raw.low,
        open: raw.open,
        volume: raw.volume,
        quoteVolume: raw.quoteVolume,
        updatedAt: raw.updatedAt || new Date().toISOString(),
        history: nextHist,
      }
      pendingRef.current[sym] = item
    },
    []
  )

  const flushPending = useCallback(() => {
    const batch = pendingRef.current
    const keys = Object.keys(batch)
    if (keys.length === 0 || !mountedRef.current) return
    pendingRef.current = {}

    const ts = batch[keys[keys.length - 1]].updatedAt
    setLastUpdatedAt(ts)
    setTickers((prev) => {
      const next = { ...prev, ...batch }
      latestTickersRef.current = next
      return next
    })
  }, [])

  const refreshRestSnapshot = useCallback(async () => {
    try {
      const res = await fetch("https://api.binance.com/api/v3/ticker/24hr", { cache: "no-store" })
      if (!res.ok) return
      const rows = (await res.json()) as Array<{
        symbol: string
        lastPrice: string
        priceChangePercent: string
        highPrice: string
        lowPrice: string
        openPrice: string
        volume: string
        quoteVolume: string
      }>
      if (!mountedRef.current) return
      for (const r of rows) {
        if (COIN_META_MAP.has(r.symbol)) {
          stageTicker({
            symbol: r.symbol,
            price: parseFloat(r.lastPrice),
            changePct: parseFloat(r.priceChangePercent),
            high: parseFloat(r.highPrice),
            low: parseFloat(r.lowPrice),
            open: parseFloat(r.openPrice),
            volume: parseFloat(r.volume),
            quoteVolume: parseFloat(r.quoteVolume),
          })
        }
      }
      flushPending()
    } catch {
      // Keep cached data silently
    }
  }, [stageTicker, flushPending])

  // Load cached snapshot on mount
  useEffect(() => {
    mountedRef.current = true
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(STORAGE_CACHE_KEY)
        if (raw && mountedRef.current) {
          const parsed = JSON.parse(raw) as Record<string, LiveTicker>
          latestTickersRef.current = parsed
          setTickers(parsed)
          setConnectionMode("cached")
        }
      } catch {
        // ignore invalid storage
      }
      void refreshRestSnapshot()
    })
    return () => {
      mountedRef.current = false
    }
  }, [refreshRestSnapshot])

  // Throttled UI flush (1.5s) and localStorage persistence (15s)
  useEffect(() => {
    const flushTimer = setInterval(flushPending, FLUSH_INTERVAL_MS)
    const persistTimer = setInterval(() => {
      const snap = latestTickersRef.current
      if (Object.keys(snap).length === 0) return
      try {
        localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(snap))
      } catch {
        // ignore quota errors
      }
    }, STORAGE_SAVE_INTERVAL_MS)

    return () => {
      clearInterval(flushTimer)
      clearInterval(persistTimer)
    }
  }, [flushPending])

  // Primary: FastAPI WebSocket (/ws/market), Fallback: Direct Binance WS
  useEffect(() => {
    let ws: WebSocket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let closedByCleanup = false
    let backendFailures = 0

    const connectDirectBinance = () => {
      if (closedByCleanup) return
      const streams = SUPPORTED_COIN_LIST.map((c) => `${c.symbol.toLowerCase()}@ticker`).join("/")
      ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`)
      ws.onopen = () => {
        if (mountedRef.current) setConnectionMode("binance-ws")
      }
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data)
          const d = msg.data ?? msg
          if (!d?.s) return
          stageTicker({
            symbol: d.s,
            price: parseFloat(d.c),
            changePct: parseFloat(d.P),
            high: parseFloat(d.h),
            low: parseFloat(d.l),
            open: parseFloat(d.o),
            volume: parseFloat(d.v),
            quoteVolume: parseFloat(d.q),
          })
        } catch {
          // ignore malformed frame
        }
      }
      ws.onerror = () => ws?.close()
      ws.onclose = () => {
        if (closedByCleanup || !mountedRef.current) return
        setConnectionMode("cached")
        reconnectTimer = setTimeout(connectBackendOrFallback, 4000)
      }
    }

    const connectBackendOrFallback = () => {
      if (closedByCleanup) return
      const backendWs = buildBackendWsUrl()
      if (!backendWs || backendFailures >= 2) {
        connectDirectBinance()
        return
      }

      try {
        ws = new WebSocket(backendWs)
        const handshakeTimeout = setTimeout(() => {
          if (ws && ws.readyState !== WebSocket.OPEN) {
            backendFailures += 1
            ws.close()
          }
        }, 2500)

        ws.onopen = () => {
          clearTimeout(handshakeTimeout)
          backendFailures = 0
          if (mountedRef.current) setConnectionMode("fastapi-ws")
        }

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data)
            if (msg.type === "snapshot" && Array.isArray(msg.data)) {
              for (const item of msg.data) stageTicker(item)
              flushPending()
            } else if (msg.type === "ticker" && msg.data) {
              stageTicker(msg.data)
            }
          } catch {
            // ignore
          }
        }

        ws.onerror = () => {
          clearTimeout(handshakeTimeout)
          backendFailures += 1
          ws?.close()
        }

        ws.onclose = () => {
          clearTimeout(handshakeTimeout)
          if (closedByCleanup || !mountedRef.current) return
          backendFailures += 1
          connectDirectBinance()
        }
      } catch {
        backendFailures += 1
        connectDirectBinance()
      }
    }

    connectBackendOrFallback()

    return () => {
      closedByCleanup = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      ws?.close()
    }
  }, [stageTicker, flushPending])

  const getTicker = useCallback(
    (symbolOrTicker: string) => {
      const upper = symbolOrTicker.toUpperCase()
      const key = upper.endsWith("USDT") ? upper : `${upper}USDT`
      return tickers[key]
    },
    [tickers]
  )

  const connected = connectionMode === "fastapi-ws" || connectionMode === "binance-ws"

  return (
    <MarketConnectionContext.Provider value={{ connectionMode, connected }}>
      <MarketDataContext.Provider
        value={{
          tickers,
          connectionMode,
          connected,
          lastUpdatedAt,
          getTicker,
          refreshRestSnapshot,
        }}
      >
        {children}
      </MarketDataContext.Provider>
    </MarketConnectionContext.Provider>
  )
}
