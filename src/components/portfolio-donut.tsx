"use client"

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts"

interface Asset {
  symbol: string
  name: string
  quantity: number
  currentPrice: number
}

const COLORS = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#06b6d4",
  "#f43f5e",
  "#64748b",
  "#84cc16",
]

const CustomTooltip = ({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ name: string; value: number; payload: { percentage: string } }>
}) => {
  if (active && payload?.[0]) {
    const d = payload[0]
    return (
      <div className="rounded-xl border border-border bg-popover px-3 py-2 shadow-xl text-xs tabular-nums">
        <p className="font-semibold text-foreground">{d.name}</p>
        <p className="text-muted-foreground font-mono">
          ${d.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </p>
        <p className="text-muted-foreground font-mono">{d.payload.percentage}%</p>
      </div>
    )
  }
  return null
}

export function PortfolioDonutChart({ assets }: { assets: Asset[] }) {
  if (assets.length === 0) return null

  const totalValue = assets.reduce((s, a) => s + a.quantity * (a.currentPrice || 0), 0)
  const chartData = assets
    .map((a) => ({
      name: a.symbol,
      value: a.quantity * (a.currentPrice || 0),
      percentage:
        totalValue > 0 ? (((a.quantity * (a.currentPrice || 0)) / totalValue) * 100).toFixed(1) : "0",
    }))
    .sort((a, b) => b.value - a.value)

  return (
    <div className="surface-card p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-sm">Portfolio Allocation</h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">Weight by current market value</p>
        </div>
        <span className="text-xs font-mono text-muted-foreground">{assets.length} assets</span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="w-[172px] h-[172px] relative shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={78}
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
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</p>
            <p className="text-sm font-mono font-bold tabular-nums">
              ${totalValue >= 1000 ? (totalValue / 1000).toFixed(1) + "K" : totalValue.toFixed(0)}
            </p>
          </div>
        </div>

        <div className="flex-1 w-full space-y-2.5">
          {chartData.map((item, i) => (
            <div key={item.name} className="space-y-1">
              <div className="flex items-center gap-2 text-xs tabular-nums">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                <span className="font-semibold flex-1">{item.name}</span>
                <span className="font-mono text-muted-foreground">{item.percentage}%</span>
                <span className="font-mono font-medium">
                  ${item.value.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </span>
              </div>
              <div className="h-1 w-full rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${item.percentage}%`,
                    background: COLORS[i % COLORS.length],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
