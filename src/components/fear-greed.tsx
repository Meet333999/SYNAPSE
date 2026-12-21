"use client"

import { useEffect, useState } from "react"

interface FearGreedProps {
  className?: string
}

export function FearGreedIndex({ className = "" }: FearGreedProps) {
  const [value, setValue] = useState<number | null>(null)
  const [label, setLabel] = useState("Unavailable")
  const [loading, setLoading] = useState(true)
  const [liveSource, setLiveSource] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function fetchIndex() {
      try {
        const res = await fetch("https://api.alternative.me/fng/?limit=1")
        if (!res.ok) throw new Error("FNG unavailable")
        const data = await res.json()
        const rawVal = parseInt(data?.data?.[0]?.value ?? "", 10)
        if (!Number.isFinite(rawVal)) throw new Error("Invalid FNG value")
        if (!cancelled) {
          setValue(rawVal)
          setLabel(data.data[0].value_classification || "Neutral")
          setLiveSource(true)
        }
      } catch {
        if (!cancelled) {
          setValue(null)
          setLabel("Unavailable")
          setLiveSource(false)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchIndex()
    return () => {
      cancelled = true
    }
  }, [])

  const numeric = value ?? 50
  const getTone = (v: number) => {
    if (v <= 25) return "text-rose-500"
    if (v <= 45) return "text-amber-500"
    if (v <= 55) return "text-foreground"
    return "text-emerald-500"
  }

  const rotation = (numeric / 100) * 180 - 90

  if (loading) {
    return (
      <div className={`surface-card p-5 ${className}`}>
        <div className="skeleton h-4 w-32 rounded-md mb-4" />
        <div className="skeleton h-20 w-full rounded-xl" />
      </div>
    )
  }

  return (
    <div className={`surface-card p-5 flex flex-col justify-between ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            Sentiment Index
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {liveSource ? "alternative.me · Daily" : "External feed unavailable"}
          </p>
        </div>
        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
          F&amp;G
        </span>
      </div>

      {value === null ? (
        <div className="py-4 text-xs text-muted-foreground">
          Fear &amp; Greed Index is temporarily unreachable.
        </div>
      ) : (
        <div className="flex items-center gap-5 pt-1">
          <div className="relative w-28 h-16 overflow-hidden shrink-0">
            <svg viewBox="0 0 120 60" className="w-28 h-14">
              <path d="M 10 56 A 50 50 0 0 1 34 12" stroke="#f43f5e" strokeWidth="6" fill="none" strokeLinecap="round" />
              <path d="M 34 12 A 50 50 0 0 1 60 6" stroke="#f59e0b" strokeWidth="6" fill="none" strokeLinecap="round" />
              <path d="M 60 6 A 50 50 0 0 1 86 12" stroke="#94a3b8" strokeWidth="6" fill="none" strokeLinecap="round" />
              <path d="M 86 12 A 50 50 0 0 1 110 56" stroke="#10b981" strokeWidth="6" fill="none" strokeLinecap="round" />
            </svg>
            <div
              className="absolute bottom-0 left-1/2 origin-bottom h-11 w-0.5 bg-foreground rounded-full transition-transform duration-700"
              style={{ transform: `translateX(-50%) rotate(${rotation}deg)` }}
            />
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full bg-foreground" />
          </div>

          <div className="tabular-nums">
            <div className="flex items-baseline gap-1.5">
              <span className={`text-3xl font-bold tracking-tight ${getTone(value)}`}>
                {value}
              </span>
              <span className="text-xs font-mono text-muted-foreground">/100</span>
            </div>
            <p className={`text-sm font-semibold mt-0.5 ${getTone(value)}`}>{label}</p>
          </div>
        </div>
      )}
    </div>
  )
}
