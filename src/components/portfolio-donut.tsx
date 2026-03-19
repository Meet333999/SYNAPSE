"use client"

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts"

interface Asset {
  symbol: string
  name: string
  quantity: number
  currentPrice: number
}

const COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#22c55e", "#ef4444", "#06b6d4", "#ec4899", "#f97316", "#84cc16", "#14b8a6"]

interface DonutChartProps {
  assets: Asset[]
}

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload?.[0]) {
    const d = payload[0]
    return (
      <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xl text-xs">
        <p className="font-semibold">{d.name}</p>
        <p className="text-muted-foreground">${d.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        <p className="text-muted-foreground">{d.payload.percentage}%</p>
      </div>
    )
  }
  return null
}

export function PortfolioDonutChart({ assets }: DonutChartProps) {
  if (assets.length === 0) return null

  const totalValue = assets.reduce((s, a) => s + a.quantity * (a.currentPrice || 0), 0)
  const chartData = assets.map(a => ({
    name: a.symbol,
    value: a.quantity * (a.currentPrice || 0),
    percentage: totalValue > 0 ? ((a.quantity * (a.currentPrice || 0)) / totalValue * 100).toFixed(1) : "0",
  })).sort((a, b) => b.value - a.value)

  return (
    <div className="rounded-2xl border border-border/60 p-5" style={{ background: "hsl(222, 47%, 13%)" }}>
      <h3 className="font-semibold text-sm mb-4">Portfolio Allocation</h3>
      <div className="flex items-center gap-6">
        <div className="w-[180px] h-[180px] relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={80}
                paddingAngle={3}
                dataKey="value"
                stroke="none"
              >
                {chartData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-[10px] text-muted-foreground">Total</p>
            <p className="text-sm font-bold">${totalValue >= 1000 ? (totalValue / 1000).toFixed(1) + "K" : totalValue.toFixed(0)}</p>
          </div>
        </div>

        <div className="flex-1 space-y-2">
          {chartData.map((item, i) => (
            <div key={item.name} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
              <span className="text-xs font-medium flex-1">{item.name}</span>
              <span className="text-xs text-muted-foreground">{item.percentage}%</span>
              <span className="text-xs font-medium">${item.value.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
