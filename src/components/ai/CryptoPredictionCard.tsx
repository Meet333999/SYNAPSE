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
} from "lucide-react"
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

  // Mini forecast path SVG
  const pathSvg = useMemo(() => {
    const pts = rawPredictions || quantiles?.median || []
    if (pts.length < 2) return null
    let min = Math.min(...pts)
    let max = Math.max(...pts)
    if (quantiles?.low?.length === pts.length) min = Math.min(min, ...quantiles.low)
    if (quantiles?.high?.length === pts.length) max = Math.max(max, ...quantiles.high)
    const span = max - min || 1
    const w = 220
    const h = 48
    const pad = 4

    const mapPt = (val: number, idx: number) => {
      const x = (idx / (pts.length - 1)) * w
      const y = h - pad - ((val - min) / span) * (h - pad * 2)
      return { x, y }
    }

    const linePoints = pts
      .map((v, i) => {
        const p = mapPt(v, i)
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
      })
      .join(" ")

    let bandPoly = ""
    if (quantiles?.low?.length === pts.length && quantiles?.high?.length === pts.length) {
      const upper = quantiles.high.map((v, i) => {
        const p = mapPt(v, i)
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
      })
      const lower = [...quantiles.low]
        .reverse()
        .map((v, revIdx) => {
          const i = pts.length - 1 - revIdx
          const p = mapPt(v, i)
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
        })
      bandPoly = [...upper, ...lower].join(" ")
    }

    return { linePoints, bandPoly }
  }, [rawPredictions, quantiles])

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

        {/* 24h Predicted Trajectory Sparkline */}
        {pathSvg && (
          <div className="surface-inset px-3.5 py-2.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">24h Trajectory Cone</p>
              <p className="text-xs font-data text-muted-foreground mt-0.5">
                10%–90% quantile envelope
              </p>
            </div>
            <svg viewBox="0 0 220 48" className="h-12 w-36 sm:w-44 shrink-0 overflow-visible">
              {pathSvg.bandPoly && (
                <polygon
                  points={pathSvg.bandPoly}
                  fill={isBull ? "#10b981" : isBear ? "#f43f5e" : "#3b82f6"}
                  fillOpacity="0.16"
                />
              )}
              <polyline
                fill="none"
                stroke={isBull ? "#10b981" : isBear ? "#f43f5e" : "#3b82f6"}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={pathSvg.linePoints}
              />
            </svg>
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
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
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
