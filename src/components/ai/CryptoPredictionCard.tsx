"use client"

import { useState, useMemo } from "react"
import {
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Clock,
  ShieldAlert,
  Loader2,
  ZoomIn,
  X,
} from "lucide-react"
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts"
import ReactMarkdown from "react-markdown"
import { type PeltRegimeInfo } from "@/app/actions"
import { AskAiTriggerButton, ContextualAskAiDrawer } from "@/components/ai/ContextualAskAi"
import { cn } from "@/lib/utils"

export interface CryptoPredictionCardProps {
  symbol: string
  modelLabel: string
  modelAttribution?: string
  currentPrice?: number
  targetPrice: number
  expectedChangePct?: number
  direction: string
  confidencePct: number
  quantiles?: {
    low: number[]
    median?: number[]
    high: number[]
  }
  rawPredictions?: number[]
  regime?: PeltRegimeInfo
  interpretation?: string | null
  geminiAvailable?: boolean
  geminiError?: string | null
  stale?: boolean
  fromCache?: boolean
  generatedAt?: string
  compact?: boolean
  focused?: boolean
  onExplainGemini?: () => void
  explainingGemini?: boolean
}

function fmtUsd(n: number) {
  if (!Number.isFinite(n) || n <= 0) return "—"
  if (n < 1) return "$" + n.toFixed(4)
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function CryptoPredictionCard({
  symbol,
  modelLabel,
  modelAttribution,
  currentPrice,
  targetPrice,
  expectedChangePct,
  direction,
  quantiles,
  rawPredictions,
  regime,
  interpretation,
  geminiAvailable,
  geminiError,
  stale,
  fromCache,
  generatedAt,
  compact = false,
  focused = false,
  onExplainGemini,
  explainingGemini = false,
}: CryptoPredictionCardProps) {
  const [expanded, setExpanded] = useState(false)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [hasInspectedZoom, setHasInspectedZoom] = useState(false)
  const [showConeInZoom, setShowConeInZoom] = useState(false)
  const [askOpen, setAskOpen] = useState(false)
  const [askBusy, setAskBusy] = useState(false)

  const upperDir = (direction || "NEUTRAL").toUpperCase()
  const isBull = upperDir === "BULLISH"
  const isBear = upperDir === "BEARISH"

  const low24 = quantiles?.low?.at(-1)
  const high24 = quantiles?.high?.at(-1)
  const computedDeltaPct =
    expectedChangePct !== undefined
      ? expectedChangePct
      : currentPrice && currentPrice > 0
      ? ((targetPrice - currentPrice) / currentPrice) * 100
      : undefined

  const forecastContextSummary = useMemo(() => {
    const parts = [
      `Asset: ${symbol} (${modelLabel})`,
      currentPrice ? `Spot Price: ${fmtUsd(currentPrice)}` : "",
      `24h Median Target: ${fmtUsd(targetPrice)} (${computedDeltaPct !== undefined ? `${computedDeltaPct >= 0 ? "+" : ""}${computedDeltaPct.toFixed(2)}%` : upperDir})`,
      `Direction: ${upperDir}`,
      low24 !== undefined && high24 !== undefined
        ? `10%-90% Quantile Range: ${fmtUsd(low24)} to ${fmtUsd(high24)}`
        : "",
      regime ? `PELT Regime: ${regime.regime} (${regime.regime_duration_hours}h) — ${regime.summary}` : "",
      interpretation ? `Gemini Market Read: ${interpretation}` : "",
    ]
    return parts.filter(Boolean).join("\n")
  }, [symbol, modelLabel, currentPrice, targetPrice, computedDeltaPct, upperDir, low24, high24, regime, interpretation])

  // Position of target median inside [low24, high24]
  const rangeMarkerPct = useMemo(() => {
    if (low24 === undefined || high24 === undefined || high24 <= low24) return 50
    return Math.max(4, Math.min(96, ((targetPrice - low24) / (high24 - low24)) * 100))
  }, [low24, high24, targetPrice])

  // Mini forecast variation SVG normalized strictly to median min/max so changes are visible
  const pathSvg = useMemo(() => {
    const pts = rawPredictions?.length ? rawPredictions : quantiles?.median || []
    if (pts.length < 2) return null

    const min = Math.min(...pts)
    const max = Math.max(...pts)
    const span = max - min
    const w = 220
    const h = 50
    const pad = 6

    const mapPt = (val: number, idx: number) => {
      const x = (idx / (pts.length - 1)) * w
      const y = span > 0 ? h - pad - ((val - min) / span) * (h - pad * 2) : h / 2
      return { x, y }
    }

    const mapped = pts.map((v, i) => ({ ...mapPt(v, i), val: v, idx: i }))
    const linePoints = mapped.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
    const areaPoints = `${mapped[0].x.toFixed(1)},${h} ${linePoints} ${mapped[mapped.length - 1].x.toFixed(1)},${h}`

    let minPt = mapped[0]
    let maxPt = mapped[0]
    for (const p of mapped) {
      if (p.val < minPt.val) minPt = p
      if (p.val > maxPt.val) maxPt = p
    }

    return {
      linePoints,
      areaPoints,
      minPt,
      maxPt,
      endPt: mapped[mapped.length - 1],
      medMin: min,
      medMax: max,
    }
  }, [rawPredictions, quantiles])

  // Hourly dataset for the interactive zoomed-in variation chart
  const zoomedSeries = useMemo(() => {
    const pts = rawPredictions?.length ? rawPredictions : quantiles?.median || []
    if (pts.length === 0) return []
    return pts.map((median, idx) => {
      const prev = idx > 0 ? pts[idx - 1] : currentPrice && currentPrice > 0 ? currentPrice : median
      const stepDeltaPct = prev > 0 ? ((median - prev) / prev) * 100 : 0
      const low = quantiles?.low?.[idx]
      const high = quantiles?.high?.[idx]
      return {
        stepLabel: `+${idx + 1}h`,
        step: idx + 1,
        median,
        band: low !== undefined && high !== undefined ? ([low, high] as [number, number]) : undefined,
        stepDeltaPct,
      }
    })
  }, [rawPredictions, quantiles, currentPrice])

  const accentHex = isBull ? "#10b981" : isBear ? "#f43f5e" : "#3b82f6"
  const sparkGradId = useMemo(
    () => `spark-${symbol.replace(/[^a-zA-Z0-9]/g, "")}-${Math.round(targetPrice * 100)}`,
    [symbol, targetPrice]
  )

  return (
    <div
      className={cn(
        "surface-card ai-output-card overflow-hidden flex flex-col justify-between",
        focused ? "ai-output-focus" : "animate-page-in"
      )}
    >
      {/* Top Header */}
      <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-full bg-secondary border border-border flex items-center justify-center font-bold text-sm">
            {symbol.slice(0, 3)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="type-card-title text-foreground">{symbol}</h4>
              <span className="text-xs font-data font-semibold px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
                {modelLabel}
              </span>
            </div>
            {modelAttribution && !compact && (
              <p className="text-xs text-muted-foreground mt-0.5">{modelAttribution}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {fromCache && (
            <span className="text-xs font-data px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
              Cached
            </span>
          )}
          {stale && (
            <span className="text-xs font-data px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-500 inline-flex items-center gap-1">
              <Clock className="h-3 w-3" /> Stale
            </span>
          )}
          <span
            className={cn(
              "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-data font-bold border",
              isBull
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                : isBear
                ? "border-rose-500/30 bg-rose-500/10 text-rose-500"
                : "border-amber-500/30 bg-amber-500/10 text-amber-500"
            )}
          >
            {isBull && <ArrowUpRight className="h-3.5 w-3.5" />}
            {isBear && <ArrowDownRight className="h-3.5 w-3.5" />}
            {upperDir}
          </span>
        </div>
      </div>

      {/* Main Numerical Body */}
      <div className="p-5 space-y-4">
        {/* Spot vs 24h Target */}
        <div className="grid grid-cols-2 gap-3">
          <div className="surface-inset p-3.5">
            <p className="type-card-label text-muted-foreground">Spot Reference</p>
            <p className="text-lg font-data font-bold text-foreground mt-1">
              {currentPrice ? fmtUsd(currentPrice) : "Live"}
            </p>
          </div>
          <div className="surface-inset p-3.5">
            <p className="type-card-label text-muted-foreground">24h Median Target</p>
            <div className="flex items-baseline gap-2 flex-wrap mt-1">
              <span className="text-lg font-data font-bold text-foreground">
                {fmtUsd(targetPrice)}
              </span>
              {computedDeltaPct !== undefined && (
                <span
                  className={cn(
                    "text-xs font-data font-semibold",
                    computedDeltaPct >= 0 ? "text-emerald-500" : "text-rose-500"
                  )}
                >
                  {computedDeltaPct >= 0 ? "+" : ""}
                  {computedDeltaPct.toFixed(2)}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 24h Predicted Variation Sparkline (Highlighted & Clickable to Zoom) */}
        {pathSvg && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setZoomOpen((z) => !z)
                setHasInspectedZoom(true)
              }}
              aria-expanded={zoomOpen}
              className={cn(
                "w-full text-left rounded-[0.95rem] px-3.5 py-2.5 flex items-center justify-between gap-3 border transition-all cursor-pointer group",
                !hasInspectedZoom && !zoomOpen
                  ? "border-blue-500/45 bg-blue-500/[0.07] hover:bg-blue-500/[0.11] shadow-[0_0_0_1px_rgba(59,130,246,0.14)]"
                  : zoomOpen
                  ? "border-blue-500/45 bg-blue-500/[0.08]"
                  : "surface-inset hover:border-foreground/30"
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {!hasInspectedZoom && !zoomOpen && (
                    <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse shrink-0" />
                  )}
                  <p className="text-xs font-semibold text-foreground">
                    24h Predicted Trajectory
                  </p>
                  <span className="inline-flex items-center gap-1 text-[10px] font-data font-semibold px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-500 border border-blue-500/25">
                    <ZoomIn className="h-2.5 w-2.5" />
                    {zoomOpen ? "Zoomed" : "Click to zoom"}
                  </span>
                </div>
                <p className="text-[11px] font-data text-muted-foreground mt-1">
                  Median swing: {fmtUsd(pathSvg.medMin)} → {fmtUsd(pathSvg.medMax)}
                </p>
              </div>
              <svg viewBox="0 0 220 50" className="h-12 w-32 sm:w-40 shrink-0 overflow-visible">
                <defs>
                  <linearGradient id={sparkGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accentHex} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={accentHex} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <polygon points={pathSvg.areaPoints} fill={`url(#${sparkGradId})`} />
                <polyline
                  fill="none"
                  stroke={accentHex}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pathSvg.linePoints}
                />
                <circle cx={pathSvg.minPt.x} cy={pathSvg.minPt.y} r="2.5" fill={accentHex} opacity="0.7" />
                <circle cx={pathSvg.maxPt.x} cy={pathSvg.maxPt.y} r="2.5" fill={accentHex} />
                <circle cx={pathSvg.endPt.x} cy={pathSvg.endPt.y} r="3" fill={accentHex} />
              </svg>
            </button>

            {/* Inline Zoomed Hourly Variation Graph */}
            {zoomOpen && zoomedSeries.length > 0 && (
              <div className="surface-inset p-3.5 space-y-3 border-blue-500/35 animate-scale-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Zoomed 24h Median Variation ({symbol})
                    </p>
                    <p className="text-[11px] font-data text-muted-foreground">
                      Low {fmtUsd(pathSvg.medMin)} (+{pathSvg.minPt.idx + 1}h) · Peak{" "}
                      {fmtUsd(pathSvg.medMax)} (+{pathSvg.maxPt.idx + 1}h)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {quantiles?.low?.length === zoomedSeries.length && (
                      <button
                        type="button"
                        onClick={() => setShowConeInZoom((v) => !v)}
                        className={cn(
                          "px-2 py-1 rounded-lg text-[10px] font-data font-semibold border transition-colors",
                          showConeInZoom
                            ? "border-blue-500/40 bg-blue-500/15 text-blue-500"
                            : "border-border bg-secondary/70 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {showConeInZoom ? "Hide 10–90% Cone" : "Show 10–90% Cone"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setZoomOpen(false)}
                      aria-label="Close zoomed forecast variation"
                      className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="h-[190px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={zoomedSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id={`${sparkGradId}-zoom`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={accentHex} stopOpacity={0.26} />
                          <stop offset="100%" stopColor={accentHex} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                      <XAxis
                        dataKey="stepLabel"
                        tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                        interval={3}
                      />
                      <YAxis
                        domain={[
                          (dataMin: number) => {
                            const span = Math.max(pathSvg.medMax - pathSvg.medMin, dataMin * 0.0005)
                            return dataMin - span * 0.18
                          },
                          (dataMax: number) => {
                            const span = Math.max(pathSvg.medMax - pathSvg.medMin, dataMax * 0.0005)
                            return dataMax + span * 0.18
                          },
                        ]}
                        tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                        width={62}
                        tickFormatter={(v: number) => fmtUsd(v)}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null
                          const d = payload[0].payload as (typeof zoomedSeries)[number]
                          return (
                            <div className="rounded-xl border border-border bg-popover px-3 py-2 shadow-lg text-[11px] font-data space-y-0.5">
                              <p className="font-semibold text-foreground">{d.stepLabel} Forecast</p>
                              <p style={{ color: accentHex }} className="font-bold">
                                Median: {fmtUsd(d.median)}
                              </p>
                              <p className={d.stepDeltaPct >= 0 ? "text-emerald-500" : "text-rose-500"}>
                                Step Δ: {d.stepDeltaPct >= 0 ? "+" : ""}
                                {d.stepDeltaPct.toFixed(3)}%
                              </p>
                              {d.band && (
                                <p className="text-muted-foreground">
                                  10%–90%: {fmtUsd(d.band[0])} – {fmtUsd(d.band[1])}
                                </p>
                              )}
                            </div>
                          )
                        }}
                      />
                      {currentPrice &&
                        currentPrice >= pathSvg.medMin * 0.995 &&
                        currentPrice <= pathSvg.medMax * 1.005 && (
                          <ReferenceLine
                            y={currentPrice}
                            stroke="hsl(var(--muted-foreground))"
                            strokeDasharray="3 3"
                          />
                        )}
                      {showConeInZoom && (
                        <Area
                          type="monotone"
                          dataKey="band"
                          stroke="none"
                          fill={accentHex}
                          fillOpacity={0.14}
                          isAnimationActive={false}
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="median"
                        stroke="none"
                        fill={`url(#${sparkGradId}-zoom)`}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="median"
                        stroke={accentHex}
                        strokeWidth={2.2}
                        dot={{ r: 2.5, fill: accentHex, strokeWidth: 0 }}
                        activeDot={{ r: 4.5 }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quantile Range Bar */}
        {low24 !== undefined && high24 !== undefined && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-data text-muted-foreground">
              <span>Low (10%): {fmtUsd(low24)}</span>
              <span>High (90%): {fmtUsd(high24)}</span>
            </div>
            <div className="relative h-2 rounded-full bg-secondary overflow-hidden">
              <div className="h-full w-full bg-gradient-to-r from-emerald-500/40 via-blue-500/45 to-rose-500/40" />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-3.5 w-1.5 rounded-full bg-foreground shadow"
                style={{ left: `${rangeMarkerPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Ask AI & PELT Regime Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <AskAiTriggerButton
            compact
            open={askOpen}
            loading={askBusy}
            onClick={() => setAskOpen((o) => !o)}
          />
          {regime && (
            <span className="font-data font-semibold uppercase px-2.5 py-0.5 rounded-full bg-secondary border border-border text-foreground/90">
              PELT: {regime.regime} ({regime.regime_duration_hours}h)
            </span>
          )}
        </div>

        <ContextualAskAiDrawer
          key={`${symbol}_${targetPrice}_${generatedAt ?? ""}`}
          open={askOpen}
          title={`${symbol} ${modelLabel} Forecast`}
          contextSummary={forecastContextSummary}
          onBusyChange={setAskBusy}
          className="rounded-xl border border-border px-4 py-3.5"
        />

        {/* Gemini Interpretation (On-Demand Only) */}
        {(interpretation || geminiError) ? (
          <div className="surface-inset p-3.5 space-y-1.5 border-l-4 border-l-cyan-500">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              {geminiAvailable === false && geminiError ? (
                <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
              ) : (
                <Sparkles className="ai-sparkle-icon h-3.5 w-3.5 text-cyan-400" />
              )}
              <span>
                {geminiError && !interpretation ? "Gemini Interpretation Unavailable" : "Gemini Market Read"}
              </span>
            </div>
            <div className="type-body-sm text-foreground/90 leading-[1.6]">
              <ReactMarkdown
                components={{
                  p: (props) => <p className="mb-1.5 last:mb-0" {...props} />,
                  ul: (props) => <ul className="list-disc pl-4 space-y-1 mb-1.5" {...props} />,
                  strong: (props) => <strong className="font-semibold text-foreground" {...props} />,
                }}
              >
                {interpretation || geminiError || ""}
              </ReactMarkdown>
            </div>
          </div>
        ) : (
          onExplainGemini && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onExplainGemini}
                disabled={explainingGemini}
                data-loading={explainingGemini}
                className="btn-gemini-glow w-full h-9 px-3.5 text-xs disabled:opacity-50"
              >
                <span className="btn-gemini-glow-inner">
                  {explainingGemini ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {explainingGemini ? "Generating Gemini Read…" : "Explain Forecast with Gemini"}
                </span>
              </button>
            </div>
          )
        )}

        {/* Expandable Step-by-Step Hourly Table */}
        {rawPredictions && rawPredictions.length > 0 && (
          <div className="pt-1 border-t border-border/70">
            <button
              onClick={() => setExpanded((e) => !e)}
              className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              <span>24-Hour Quantile Schedule</span>
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {expanded && (
              <div className="mt-2 max-h-[200px] overflow-y-auto rounded-xl border border-border bg-secondary/35 animate-scale-in">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left px-3 py-2 font-medium">Step</th>
                      <th className="text-right px-3 py-2 font-medium">Low 10%</th>
                      <th className="text-right px-3 py-2 font-medium">Median</th>
                      <th className="text-right px-3 py-2 font-medium">High 90%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-data">
                    {rawPredictions.map((val, i) => (
                      <tr key={i} className="hover:bg-secondary/50">
                        <td className="px-3 py-1.5 text-muted-foreground">+{i + 1}h</td>
                        <td className="px-3 py-1.5 text-right text-muted-foreground">
                          {quantiles?.low?.[i] !== undefined ? fmtUsd(quantiles.low[i]) : "—"}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold text-foreground">
                          {fmtUsd(val)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-muted-foreground">
                          {quantiles?.high?.[i] !== undefined ? fmtUsd(quantiles.high[i]) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {generatedAt && (
          <p className="text-xs font-data text-muted-foreground text-right">
            Updated {new Date(generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
        )}
      </div>
    </div>
  )
}
