"use client"

import { useMemo } from "react"

interface SparklineProps {
  data: number[]
  color?: string
}

/**
 * Lightweight pure-SVG sparkline (replaces per-card Recharts instances +
 * ResizeObservers to minimize browser heap and layout overhead).
 */
export function Sparkline({ data, color = "#10b981" }: SparklineProps) {
  const points = useMemo(() => {
    if (data.length < 2) return ""
    let min = Infinity
    let max = -Infinity
    for (let i = 0; i < data.length; i++) {
      if (data[i] < min) min = data[i]
      if (data[i] > max) max = data[i]
    }
    const span = max - min || 1
    const w = 80
    const h = 32
    const pad = 2
    return data
      .map((val, idx) => {
        const x = (idx / (data.length - 1)) * w
        const y = h - pad - ((val - min) / span) * (h - pad * 2)
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(" ")
  }, [data])

  if (data.length < 2) {
    return (
      <div className="h-9 w-20 flex items-center justify-center text-xs font-mono text-muted-foreground/50">
        —
      </div>
    )
  }

  return (
    <svg
      viewBox="0 0 80 32"
      className="h-9 w-20 overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  )
}
