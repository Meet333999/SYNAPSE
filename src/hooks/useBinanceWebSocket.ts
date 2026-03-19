import { useState, useEffect } from "react"

export interface TickerData {
  symbol: string
  price: string
  priceChangePercent: string
}

export function useBinanceWebSocket(symbols: string[]) {
  const [data, setData] = useState<Record<string, TickerData>>({})

  useEffect(() => {
    if (!symbols.length) return

    const streams = symbols.map((s) => `${s.toLowerCase()}@ticker`).join("/")
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${streams}`)

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data)
      setData((prev) => ({
        ...prev,
        [msg.s]: {
          symbol: msg.s,
          price: parseFloat(msg.c).toFixed(2),
          priceChangePercent: parseFloat(msg.P).toFixed(2),
        },
      }))
    }

    return () => {
      ws.close()
    }
  }, [symbols])

  return data
}
