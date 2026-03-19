"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { 
  ArrowUpRight, ArrowDownRight, RefreshCw, BarChart2, Activity,
  DollarSign, TrendingUp, Wifi 
} from "lucide-react"
import { Sparkline } from "@/components/sparkline"
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts"

interface CoinData {
  symbol: string
  name: string
  icon: string
  price: number
  change: number
  high: number
  low: number
  volume: string
  history: number[]
}

const COINS: { symbol: string; name: string; icon: string }[] = [
  { symbol: "BTCUSDT", name: "Bitcoin", icon: "₿" },
  { symbol: "ETHUSDT", name: "Ethereum", icon: "Ξ" },
  { symbol: "SOLUSDT", name: "Solana", icon: "◎" },
  { symbol: "BNBUSDT", name: "BNB", icon: "B" },
  { symbol: "ADAUSDT", name: "Cardano", icon: "₳" },
  { symbol: "XRPUSDT", name: "XRP", icon: "✕" },
]

const TIME_FILTERS = ["1D", "7D", "1M", "3M", "1Y"]

function generateMockHistory(base: number, points = 50) {
  const data = []
  let val = base * 0.9
  for (let i = 0; i < points; i++) {
    val = val + (Math.random() - 0.48) * val * 0.02
    data.push({ time: i, price: Math.max(val, base * 0.5) })
  }
  return data
}

function StatCard({ title, value, sub, icon: Icon, trend }: any) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5" style={{background: "hsl(222, 47%, 13%)"}}>
      <div className="flex items-start justify-between mb-3">
        <p className="text-sm text-muted-foreground font-medium">{title}</p>
        <div className="p-2 rounded-lg bg-blue-600/10 border border-blue-500/20">
          <Icon className="h-4 w-4 text-blue-400" />
        </div>
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      {sub && <p className={`text-xs mt-1 ${trend === "up" ? "text-green-400" : trend === "down" ? "text-red-400" : "text-muted-foreground"}`}>{sub}</p>}
    </div>
  )
}

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xl">
        <p className="text-xs text-muted-foreground mb-1">Price</p>
        <p className="text-sm font-bold text-foreground">${payload[0].value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
      </div>
    )
  }
  return null
}

export default function DashboardPage() {
  const [coins, setCoins] = useState<Record<string, CoinData>>({})
  const [selected, setSelected] = useState("BTCUSDT")
  const [timeFilter, setTimeFilter] = useState("1D")
  const [chartData, setChartData] = useState<any[]>([])
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const historyRef = useRef<Record<string, number[]>>({})

  const initCoins = useCallback(() => {
    const init: Record<string, CoinData> = {}
    COINS.forEach(c => {
      const base = { BTCUSDT: 68000, ETHUSDT: 3500, SOLUSDT: 145, BNBUSDT: 570, ADAUSDT: 0.45, XRPUSDT: 0.65 }[c.symbol] || 100
      historyRef.current[c.symbol] = []
      init[c.symbol] = { ...c, price: base, change: 0, high: base * 1.02, low: base * 0.98, volume: "–", history: [] }
    })
    setCoins(init)
    setChartData(generateMockHistory(68000))
  }, [])

  useEffect(() => {
    initCoins()
    const streams = COINS.map(c => `${c.symbol.toLowerCase()}@ticker`).join("/")
    const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${streams}`)
    wsRef.current = ws

    ws.onopen = () => setConnected(true)
    ws.onclose = () => setConnected(false)

    ws.onmessage = (ev) => {
      const d = JSON.parse(ev.data)
      const price = parseFloat(d.c)
      const change = parseFloat(d.P)
      
      historyRef.current[d.s] = [...(historyRef.current[d.s] || []).slice(-49), price]
      
      setCoins(prev => ({
        ...prev,
        [d.s]: {
          ...prev[d.s],
          price,
          change,
          high: parseFloat(d.h),
          low: parseFloat(d.l),
          volume: (parseFloat(d.v) / 1e6).toFixed(1) + "M",
          history: historyRef.current[d.s],
        }
      }))
    }

    return () => ws.close()
  }, [initCoins])

  const selectedCoin = coins[selected]

  useEffect(() => {
    if (selectedCoin?.price) {
      setChartData(generateMockHistory(selectedCoin.price))
    }
  }, [selected, timeFilter])

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Market Cap" value="$2.41T" sub="+3.2% this week" icon={DollarSign} trend="up" />
        <StatCard title="BTC Dominance" value="52.4%" sub="-0.3% today" icon={BarChart2} trend="down" />
        <StatCard title="24h Volume" value="$144B" sub="+18% vs avg" icon={Activity} trend="up" />
        <StatCard title="Active Pairs" value="1,847" sub="Binance Global" icon={TrendingUp} trend="neutral" />
      </div>

      {/* Top Coins Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            Top Cryptocurrencies
            <span className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${connected ? "bg-green-500/10 text-green-400 border border-green-500/20" : "bg-red-500/10 text-red-400 border border-red-500/20"}`}>
              <Wifi className="h-3 w-3" />
              {connected ? "Live" : "Offline"}
            </span>
          </h2>
          <RefreshCw className="h-4 w-4 text-muted-foreground animate-spin" style={{animationDuration: "3s"}} />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {COINS.map((c) => {
            const coin = coins[c.symbol]
            if (!coin) return null
            const isUp = coin.change >= 0
            const isSelected = selected === c.symbol

            return (
              <button
                key={c.symbol}
                onClick={() => setSelected(c.symbol)}
                className={`rounded-2xl p-4 border text-left transition-all hover:scale-[1.02] ${
                  isSelected
                    ? "border-blue-500/50 bg-blue-600/10 shadow-lg shadow-blue-500/10"
                    : "border-border/60 hover:border-border"
                }`}
                style={{background: isSelected ? undefined : "hsl(222, 47%, 13%)"}}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-lg font-bold leading-none">{c.icon}</span>
                  <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${isUp ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                    {isUp ? "+" : ""}{coin.change.toFixed(2)}%
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-1">{c.name}</p>
                <p className="text-sm font-bold text-foreground">
                  ${coin.price < 1 ? coin.price.toFixed(4) : coin.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <div className="mt-2">
                  <Sparkline data={coin.history.length > 1 ? coin.history : [coin.price, coin.price]} color={isUp ? "#22c55e" : "#ef4444"} />
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Detailed Chart */}
      <div className="rounded-2xl border border-border/60 overflow-hidden" style={{background: "hsl(222, 47%, 13%)"}}>
        <div className="flex items-start justify-between p-5 border-b border-border/60">
          <div>
            {selectedCoin && (
              <>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-2xl">{selectedCoin.icon}</span>
                  <span className="text-lg font-bold">{selectedCoin.name}</span>
                  <span className={`flex items-center text-sm font-semibold ${selectedCoin.change >= 0 ? "text-green-400" : "text-red-400"}`}>
                    {selectedCoin.change >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                    {Math.abs(selectedCoin.change).toFixed(2)}%
                  </span>
                </div>
                <p className="text-3xl font-bold">
                  ${selectedCoin.price < 1 ? selectedCoin.price.toFixed(4) : selectedCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </p>
                <div className="flex gap-4 mt-2 text-xs text-muted-foreground">
                  <span>H: <span className="text-green-400">${selectedCoin.high?.toLocaleString(undefined, {maximumFractionDigits: 2})}</span></span>
                  <span>L: <span className="text-red-400">${selectedCoin.low?.toLocaleString(undefined, {maximumFractionDigits: 2})}</span></span>
                  <span>Vol: {selectedCoin.volume}</span>
                </div>
              </>
            )}
          </div>
          <div className="flex gap-1">
            {TIME_FILTERS.map(f => (
              <button
                key={f}
                onClick={() => setTimeFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  timeFilter === f ? "bg-blue-600 text-white" : "text-muted-foreground hover:text-foreground hover:bg-secondary/80"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="p-5 h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="time" hide />
              <YAxis domain={["auto", "auto"]} hide />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="price"
                stroke="#3b82f6"
                strokeWidth={2}
                fill="url(#priceGradient)"
                dot={false}
                activeDot={{ r: 4, fill: "#3b82f6" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
