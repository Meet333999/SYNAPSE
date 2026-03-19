"use client"

import { useMemo } from "react"
import { Line, LineChart, ResponsiveContainer, YAxis } from "recharts"

interface SparklineProps {
  data: number[]
  color?: string
}

export function Sparkline({ data, color = "#22c55e" }: SparklineProps) {
  const chartData = useMemo(() => data.map((val, i) => ({ val, i })), [data])

  if (data.length < 2) return <div className="h-10 w-20 opacity-20 flex items-center justify-center text-xs text-muted-foreground">–</div>

  return (
    <div className="h-10 w-20">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData}>
          <YAxis domain={["dataMin", "dataMax"]} hide />
          <Line
            type="monotone"
            dataKey="val"
            stroke={color}
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
