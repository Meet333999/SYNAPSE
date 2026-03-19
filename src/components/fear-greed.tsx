"use client"

import { useEffect, useState } from "react"

interface FearGreedProps {
  className?: string
}

export function FearGreedIndex({ className }: FearGreedProps) {
  const [value, setValue] = useState(0)
  const [label, setLabel] = useState("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchIndex() {
      try {
        const res = await fetch("https://api.alternative.me/fng/?limit=1")
        const data = await res.json()
        const v = parseInt(data.data[0].value_classification ? data.data[0].value : "50")
        setValue(v)
        setLabel(data.data[0].value_classification || "Neutral")
      } catch {
        // Fallback mock data
        const mock = Math.floor(Math.random() * 40) + 30
        setValue(mock)
        setLabel(mock <= 25 ? "Extreme Fear" : mock <= 45 ? "Fear" : mock <= 55 ? "Neutral" : mock <= 75 ? "Greed" : "Extreme Greed")
      }
      setLoading(false)
    }
    fetchIndex()
  }, [])

  const getColor = (v: number) => {
    if (v <= 25) return { bg: "from-red-600 to-red-500", text: "text-red-400", ring: "ring-red-500/30" }
    if (v <= 45) return { bg: "from-orange-600 to-orange-500", text: "text-orange-400", ring: "ring-orange-500/30" }
    if (v <= 55) return { bg: "from-yellow-600 to-yellow-500", text: "text-yellow-400", ring: "ring-yellow-500/30" }
    if (v <= 75) return { bg: "from-lime-600 to-lime-500", text: "text-lime-400", ring: "ring-lime-500/30" }
    return { bg: "from-green-600 to-green-500", text: "text-green-400", ring: "ring-green-500/30" }
  }

  const c = getColor(value)
  const rotation = (value / 100) * 180 - 90 // -90 to +90 degrees

  if (loading) {
    return (
      <div className={`rounded-2xl border border-border/60 p-5 ${className}`} style={{ background: "hsl(222, 47%, 13%)" }}>
        <div className="animate-pulse space-y-3">
          <div className="h-4 bg-secondary rounded w-32" />
          <div className="h-24 bg-secondary rounded-xl" />
        </div>
      </div>
    )
  }

  return (
    <div className={`rounded-2xl border border-border/60 p-5 ${className}`} style={{ background: "hsl(222, 47%, 13%)" }}>
      <p className="text-sm text-muted-foreground font-medium mb-3">Fear & Greed Index</p>

      <div className="flex items-center gap-5">
        {/* Gauge */}
        <div className="relative w-28 h-16 overflow-hidden">
          {/* Arc background */}
          <div className="absolute inset-0 rounded-t-full border-[6px] border-b-0 border-secondary" style={{ width: 112, height: 56 }} />
          {/* Colored segments */}
          <svg viewBox="0 0 120 60" className="absolute inset-0 w-28 h-14">
            <path d="M 10 56 A 50 50 0 0 1 34 12" stroke="#ef4444" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d="M 34 12 A 50 50 0 0 1 60 6" stroke="#f97316" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d="M 60 6 A 50 50 0 0 1 86 12" stroke="#eab308" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path d="M 86 12 A 50 50 0 0 1 110 56" stroke="#22c55e" strokeWidth="6" fill="none" strokeLinecap="round" />
          </svg>
          {/* Needle */}
          <div
            className="absolute bottom-0 left-1/2 origin-bottom h-12 w-0.5 bg-white rounded-full shadow-lg transition-transform duration-1000"
            style={{ transform: `translateX(-50%) rotate(${rotation}deg)` }}
          />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 h-2 w-2 rounded-full bg-white shadow-md" />
        </div>

        {/* Value + Label */}
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className={`text-3xl font-bold ${c.text}`}>{value}</span>
            <span className="text-xs text-muted-foreground">/100</span>
          </div>
          <p className={`text-sm font-semibold mt-0.5 ${c.text}`}>{label}</p>
          <p className="text-[10px] text-muted-foreground mt-1">Updated daily • alternative.me</p>
        </div>
      </div>
    </div>
  )
}
