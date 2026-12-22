"use client"

import { useState, useCallback, useMemo } from "react"
import {
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  GitCompareArrows,
  Loader2,
  Sparkles,
  Clock,
  Cpu,
  Info,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { AiAnalysisPanel } from "@/components/ai/AiAnalysisPanel"
import {
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea,
} from "recharts"
import {
  getForecastAction,
  compareForecastModelsAction,
  explainForecastWithGeminiAction,
  explainComparisonWithGeminiAction,
  type ChronosForecastResponse,
  type ChronosComparisonResponse,
  type ModelChoice,
} from "@/app/actions"
import { SUPPORTED_COIN_LIST, useMarketData } from "@/context/MarketDataContext"
import { useAuth } from "@/context/AuthContext"
import { cn } from "@/lib/utils"

interface ChartRow {
  label: string
  timestamp: string
  actual?: number
  c2Median?: number
  c2Band?: [number, number]
  c3Median?: number
  c3Band?: [number, number]
  isNow?: boolean
}

function fmtPrice(n: number) {
  if (!Number.isFinite(n)) return "—"
  if (n < 1) return "$" + n.toFixed(4)
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtTime(iso: string) {
  try {
    const d = new Date(iso)
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  } catch {
    return iso
  }
}

function RegimeBadge({ regime }: { regime: "bull" | "bear" | "neutral" }) {
  const styles = {
    bull: "border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
    bear: "border-rose-500/30 bg-rose-500/10 text-rose-500",
    neutral: "border-amber-500/30 bg-amber-500/10 text-amber-500",
  }
  return (
    <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border uppercase", styles[regime])}>
      {regime} Regime
    </span>
  )
}

function DirectionPill({ dir }: { dir: string }) {
  const upper = dir.toUpperCase()
  const cls =
    upper === "BULLISH"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
      : upper === "BEARISH"
      ? "border-rose-500/30 bg-rose-500/10 text-rose-500"
      : "border-amber-500/30 bg-amber-500/10 text-amber-500"
  return (
    <span className={cn("inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border", cls)}>
      {upper === "BULLISH" && <ArrowUpRight className="h-3 w-3" />}
      {upper === "BEARISH" && <ArrowDownRight className="h-3 w-3" />}
      {upper}
    </span>
  )
}

const ForecastTooltip = ({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ name: string; value: number | [number, number]; payload: ChartRow }>
}) => {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="rounded-xl border border-border bg-popover px-3.5 py-2.5 shadow-xl text-xs space-y-1 tabular-nums">
      <p className="font-mono text-[11px] text-muted-foreground">
        {new Date(row.timestamp).toLocaleString([], {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </p>
      {row.actual !== undefined && (
        <p className="font-semibold text-foreground">Actual: {fmtPrice(row.actual)}</p>
      )}
      {row.c2Median !== undefined && (
        <p className="font-semibold text-blue-500">
          Chronos-2: {fmtPrice(row.c2Median)}
          {row.c2Band && (
            <span className="text-[10px] text-muted-foreground font-mono ml-1.5">
              ({fmtPrice(row.c2Band[0])} – {fmtPrice(row.c2Band[1])})
            </span>
          )}
        </p>
      )}
      {row.c3Median !== undefined && (
        <p className="font-semibold text-amber-500">
          Chronos-3: {fmtPrice(row.c3Median)}
          {row.c3Band && (
            <span className="text-[10px] text-muted-foreground font-mono ml-1.5">
              ({fmtPrice(row.c3Band[0])} – {fmtPrice(row.c3Band[1])})
            </span>
          )}
        </p>
      )}
    </div>
  )
}

export default function ForecastPage() {
  const { getTicker } = useMarketData()
  const { experienceLevel } = useAuth()
  const [symbol, setSymbol] = useState("BTCUSDT")
  const [selectedModel, setSelectedModel] = useState<ModelChoice>("chronos-2")
  const [compareMode, setCompareMode] = useState(false)
  const [includeBacktest, setIncludeBacktest] = useState(true)

  const [loading, setLoading] = useState(false)
  const [explainingGemini, setExplainingGemini] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [singleData, setSingleData] = useState<ChronosForecastResponse | null>(null)
  const [compareData, setCompareData] = useState<ChronosComparisonResponse | null>(null)
  const [shouldFocusOutput, setShouldFocusOutput] = useState(false)
  const [chartViewMode, setChartViewMode] = useState<"full" | "zoomed">("full")
  const [hasInspectedZoom, setHasInspectedZoom] = useState(false)
  const [showBandInZoom, setShowBandInZoom] = useState(false)

  const runForecast = useCallback(async (focusOnFinish = true) => {
    setLoading(true)
    setError(null)
    if (compareMode) {
      const res = await compareForecastModelsAction(symbol, includeBacktest, 3, experienceLevel, false)
      if (res.ok) {
        setCompareData(res.data)
        setChartViewMode("full")
        setHasInspectedZoom(false)
        if (focusOnFinish) setShouldFocusOutput(false)
      } else {
        setError(res.error)
      }
    } else {
      const res = await getForecastAction(symbol, selectedModel, includeBacktest, experienceLevel, false)
      if (res.ok) {
        setSingleData(res.data)
        setChartViewMode("full")
        setHasInspectedZoom(false)
        if (focusOnFinish) setShouldFocusOutput(false)
      } else {
        setError(res.error)
      }
    }
    setLoading(false)
  }, [symbol, selectedModel, compareMode, includeBacktest, experienceLevel])

  const explainWithGemini = async () => {
    setExplainingGemini(true)
    if (compareMode && compareData) {
      const interp = await explainComparisonWithGeminiAction(compareData, experienceLevel)
      setCompareData({
        ...compareData,
        geminiComparison: interp.text,
        geminiAvailable: interp.available,
        geminiError: interp.error,
      })
      setShouldFocusOutput(true)
    } else if (!compareMode && singleData) {
      const interp = await explainForecastWithGeminiAction(singleData, experienceLevel)
      setSingleData({
        ...singleData,
        geminiInterpretation: interp.text,
        geminiAvailable: interp.available,
        geminiError: interp.error,
      })
      setShouldFocusOutput(true)
    }
    setExplainingGemini(false)
  }

  const liveTicker = getTicker(symbol)
  const activeHistory = compareMode ? compareData?.history : singleData?.history
  const activeRegime = compareMode ? compareData?.regime : singleData?.regime
  const activeCurrentPrice =
    liveTicker?.price ??
    (compareMode ? compareData?.currentPrice : singleData?.currentPrice) ??
    0

  // Merge history + 24h future predictions into one continuous chart series
  const { chartRows, nowLabel, lastForecastLabel, zoomedRows, zoomedStats } = useMemo(() => {
    const rows: ChartRow[] = []
    let anchorLabel = ""

    if (activeHistory?.length) {
      const tail = activeHistory.slice(-48)
      tail.forEach((h, i) => {
        const isLast = i === tail.length - 1
        const lbl = isLast ? "NOW" : fmtTime(h.timestamp)
        if (isLast) anchorLabel = lbl
        rows.push({
          label: lbl,
          timestamp: h.timestamp,
          actual: h.close,
          ...(isLast && !compareMode && singleData
            ? { c2Median: singleData.modelKey === "chronos-2" ? h.close : undefined, c3Median: singleData.modelKey === "chronos-3" ? h.close : undefined }
            : {}),
          ...(isLast && compareMode && compareData
            ? { c2Median: h.close, c3Median: h.close }
            : {}),
          isNow: isLast,
        })
      })
    }

    if (!compareMode && singleData) {
      singleData.forecast.forEach((step) => {
        const isC2 = singleData.modelKey === "chronos-2"
        rows.push({
          label: `+${step.step}h`,
          timestamp: step.timestamp,
          ...(isC2
            ? { c2Median: step.median, c2Band: [step.low, step.high] }
            : { c3Median: step.median, c3Band: [step.low, step.high] }),
        })
      })
    } else if (compareMode && compareData) {
      const len = compareData.chronos2.forecast.length
      for (let i = 0; i < len; i++) {
        const s2 = compareData.chronos2.forecast[i]
        const s3 = compareData.chronos3.forecast[i]
        rows.push({
          label: `+${s2.step}h`,
          timestamp: s2.timestamp,
          c2Median: s2.median,
          c2Band: [s2.low, s2.high],
          c3Median: s3.median,
          c3Band: [s3.low, s3.high],
        })
      }
    }

    const endLabel = rows.length > 0 && rows[rows.length - 1].label.startsWith("+") ? rows[rows.length - 1].label : ""
    const zRows = rows.filter((r) => r.isNow || r.label.startsWith("+"))
    const medianVals: number[] = []
    for (const r of zRows) {
      if (r.c2Median !== undefined) medianVals.push(r.c2Median)
      if (r.c3Median !== undefined) medianVals.push(r.c3Median)
    }
    const zMin = medianVals.length ? Math.min(...medianVals) : 0
    const zMax = medianVals.length ? Math.max(...medianVals) : 0
    const zSwingPct = zMin > 0 ? ((zMax - zMin) / zMin) * 100 : 0

    return {
      chartRows: rows,
      nowLabel: anchorLabel,
      lastForecastLabel: endLabel,
      zoomedRows: zRows,
      zoomedStats: { min: zMin, max: zMax, swingPct: zSwingPct },
    }
  }, [activeHistory, compareMode, singleData, compareData])

  const displayedChartRows = chartViewMode === "zoomed" && zoomedRows.length > 1 ? zoomedRows : chartRows
  const isZoomedView = chartViewMode === "zoomed" && zoomedRows.length > 1

  const enterZoomedView = useCallback(() => {
    if (zoomedRows.length <= 1) return
    setChartViewMode("zoomed")
    setHasInspectedZoom(true)
  }, [zoomedRows.length])

  const primaryEval = compareMode ? compareData?.chronos2.evaluation : singleData?.evaluation
  const secondaryEval = compareMode ? compareData?.chronos3.evaluation : undefined

  return (
    <div className="space-y-6 relative">
      {loading && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
          <div className="h-full w-1/3 bg-primary animate-loading-bar" />
        </div>
      )}
      {/* Control Strip */}
      <div className="surface-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Asset selector */}
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground mb-1">
              Cryptocurrency
            </label>
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="h-10 px-3.5 rounded-xl bg-secondary border border-border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {SUPPORTED_COIN_LIST.map((c) => (
                <option key={c.symbol} value={c.symbol}>
                  {c.ticker} — {c.name} {c.primary ? "" : "(Extended)"}
                </option>
              ))}
            </select>
          </div>

          {/* Model Segmented Control */}
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground mb-1">
              Forecasting Engine
            </label>
            <div className="inline-flex p-1 rounded-xl bg-secondary border border-border">
              <button
                onClick={() => {
                  setCompareMode(false)
                  setSelectedModel("chronos-2")
                }}
                className={cn(
                  "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
                  !compareMode && selectedModel === "chronos-2"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Chronos-2
              </button>
              <button
                onClick={() => {
                  setCompareMode(false)
                  setSelectedModel("chronos-3")
                }}
                className={cn(
                  "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all",
                  !compareMode && selectedModel === "chronos-3"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Chronos-3
              </button>
              <button
                onClick={() => setCompareMode(true)}
                className={cn(
                  "px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all",
                  compareMode
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <GitCompareArrows className="h-3.5 w-3.5" />
                Compare Models
              </button>
            </div>
          </div>

          {/* Backtest Toggle */}
          <div className="pt-4 sm:pt-5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeBacktest}
                onChange={(e) => setIncludeBacktest(e.target.checked)}
                className="rounded border-border accent-blue-600"
              />
              Rolling-origin backtest
            </label>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {activeCurrentPrice > 0 && (
            <div className="text-right tabular-nums pr-2">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Live Spot ({symbol.replace("USDT", "")})
              </p>
              <p className="text-lg font-mono font-bold text-foreground">
                {fmtPrice(activeCurrentPrice)}
              </p>
            </div>
          )}
          <button
            onClick={() => void runForecast(true)}
            disabled={loading}
            data-loading={loading}
            className="btn-gemini-glow h-10 px-4 text-xs disabled:opacity-50"
          >
            <span className="btn-gemini-glow-inner">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {loading ? "Running Inference…" : "Run Forecast"}
            </span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-rose-500">Forecasting Backend Error</p>
            <p className="text-foreground/85">{error}</p>
            <p className="text-muted-foreground">
              Start FastAPI with{" "}
              <code className="font-mono px-1.5 py-0.5 rounded bg-secondary">
                uvicorn backend.app.main:app --port 8000
              </code>
              .
            </p>
          </div>
        </div>
      )}

      {/* Stale Data Warning */}
      {!compareMode && singleData?.stale && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-center gap-2.5 text-xs text-amber-500">
          <Clock className="h-4 w-4 shrink-0" />
          <span>
            Showing last cached forecast from {new Date(singleData.generatedAt).toLocaleString()} (stale fallback:{" "}
            {singleData.staleReason || "service temporarily unavailable"}).
          </span>
        </div>
      )}

      {/* KPI Summary Strip */}
      {loading && !singleData && !compareData ? (
        <div aria-busy="true" aria-label="Loading forecast metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card p-5 space-y-3">
              <div aria-hidden="true" className="skeleton skeleton--text-sm w-24" />
              <div aria-hidden="true" className="skeleton skeleton--text h-7 w-32" />
              <div aria-hidden="true" className="skeleton skeleton--text-sm w-20" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 stagger-in">
          {/* Card 1: Inverted Hero Contrast Card */}
          <div className="surface-hero p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] opacity-70">
                {compareMode ? "Chronos-2 vs 3 (24h)" : `${singleData?.modelMetadata.displayName ?? "Model"} 24h Target`}
              </span>
              {!compareMode && singleData && <DirectionPill dir={singleData.direction} />}
              {compareMode && compareData && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10">
                  {compareData.comparison.agreement ? "Aligned" : "Divergent"}
                </span>
              )}
            </div>

            {!compareMode && singleData ? (
              <div className="mt-3 tabular-nums">
                <p className="text-2xl font-mono font-bold">
                  {fmtPrice(singleData.targetPrice)}
                </p>
                <p
                  className={cn(
                    "text-xs font-mono mt-1",
                    singleData.expectedChangePct >= 0 ? "text-emerald-400" : "text-rose-400"
                  )}
                >
                  {singleData.expectedChangePct >= 0 ? "+" : ""}
                  {singleData.expectedChangePct.toFixed(2)}% vs spot · Conf{" "}
                  {(singleData.confidence * 100).toFixed(0)}%
                </p>
              </div>
            ) : compareMode && compareData ? (
              <div className="mt-3 space-y-1 tabular-nums text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-blue-400">Chronos-2:</span>
                  <span className="font-bold">{fmtPrice(compareData.chronos2.targetPrice)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-amber-400">Chronos-3:</span>
                  <span className="font-bold">{fmtPrice(compareData.chronos3.targetPrice)}</span>
                </div>
                <p className="text-[11px] opacity-70 pt-1">
                  Target Δ: {compareData.comparison.endTargetDeltaPct >= 0 ? "+" : ""}
                  {compareData.comparison.endTargetDeltaPct.toFixed(2)}%
                </p>
              </div>
            ) : (
              <p className="text-sm opacity-60 mt-4">—</p>
            )}
          </div>

          {/* Card 2: Quantile Interval */}
          <div className="surface-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                24h Quantile Cone (10%–90%)
              </span>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </div>
            {!compareMode && singleData ? (
              <div className="mt-3 tabular-nums">
                <p className="text-lg font-mono font-bold text-foreground">
                  {fmtPrice(singleData.quantiles.low[23])} – {fmtPrice(singleData.quantiles.high[23])}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Avg horizon spread: {singleData.uncertaintyAvgPct.toFixed(2)}%
                </p>
              </div>
            ) : compareMode && compareData ? (
              <div className="mt-3 tabular-nums space-y-1 text-xs font-mono">
                <p className="text-foreground">
                  C2: {fmtPrice(compareData.chronos2.quantiles.low[23])}–{fmtPrice(compareData.chronos2.quantiles.high[23])}
                </p>
                <p className="text-muted-foreground">
                  C3: {fmtPrice(compareData.chronos3.quantiles.low[23])}–{fmtPrice(compareData.chronos3.quantiles.high[23])}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground mt-4">—</p>
            )}
          </div>

          {/* Card 3: PELT Market Regime */}
          <div className="surface-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                PELT Regime Detector
              </span>
              {activeRegime && <RegimeBadge regime={activeRegime.regime} />}
            </div>
            {activeRegime ? (
              <div className="mt-3 tabular-nums">
                <p className="text-lg font-mono font-bold text-foreground">
                  {activeRegime.regime_duration_hours}h duration
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {activeRegime.changepoints.length} changepoint(s) · 24h Vol{" "}
                  {activeRegime.volatility_24h_pct.toFixed(2)}%
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground mt-4">—</p>
            )}
          </div>

          {/* Card 4: Runtime Telemetry */}
          <div className="surface-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Inference Telemetry
              </span>
              <Cpu className="h-4 w-4 text-muted-foreground" />
            </div>
            {!compareMode && singleData ? (
              <div className="mt-3 tabular-nums">
                <p className="text-lg font-mono font-bold text-foreground">
                  {singleData.metrics.latencyMs.toFixed(0)} ms
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {singleData.metrics.device.toUpperCase()} · {singleData.metrics.memoryRssMb.toFixed(0)} MB RSS
                  {singleData.metrics.cached ? " · Cached" : ""}
                </p>
              </div>
            ) : compareMode && compareData ? (
              <div className="mt-3 tabular-nums">
                <p className="text-sm font-mono font-bold text-foreground">
                  C2: {compareData.chronos2.metrics.latencyMs.toFixed(0)}ms · C3:{" "}
                  {compareData.chronos3.metrics.latencyMs.toFixed(0)}ms
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  168h encoder → 24h horizon
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground mt-4">—</p>
            )}
          </div>
        </div>
      )}

      {/* Main Forecast Chart */}
      <div className="surface-card p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {isZoomedView
                ? "Zoomed 24-Hour Predicted Variation (+1h to +24h)"
                : "Historical Close vs. 24-Hour Quantile Forecast"}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isZoomedView
                ? `Tightly scaled to hourly median movement (${fmtPrice(zoomedStats.min)} – ${fmtPrice(zoomedStats.max)}, ${zoomedStats.swingPct.toFixed(2)}% range) so up/down variations are clear.`
                : "Solid line: actual Binance 1h closes (48h window). Shaded right zone: 24h predicted curve — click the highlighted forecast zone to zoom in."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {chartRows.length > 0 && zoomedRows.length > 1 && (
              <div className="inline-flex p-0.5 rounded-xl bg-secondary border border-border">
                <button
                  type="button"
                  onClick={() => setChartViewMode("full")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all inline-flex items-center gap-1",
                    !isZoomedView
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <ZoomOut className="h-3 w-3" />
                  48h + Cone
                </button>
                <button
                  type="button"
                  onClick={enterZoomedView}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all inline-flex items-center gap-1",
                    isZoomedView
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <ZoomIn className="h-3 w-3" />
                  Zoom +24h
                </button>
              </div>
            )}

            {isZoomedView && !compareMode && (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showBandInZoom}
                  onChange={(e) => setShowBandInZoom(e.target.checked)}
                  className="rounded border-border accent-blue-600"
                />
                10–90% Cone
              </label>
            )}

            {!isZoomedView && (
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-foreground inline-block" /> Actual
              </span>
            )}
            {(compareMode || selectedModel === "chronos-2") && (
              <span className="flex items-center gap-1.5 text-blue-500 font-medium">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-blue-500 inline-block" /> Chronos-2
              </span>
            )}
            {(compareMode || selectedModel === "chronos-3") && (
              <span className="flex items-center gap-1.5 text-amber-500 font-medium">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-amber-500 inline-block" /> Chronos-3
              </span>
            )}
          </div>
        </div>

        {/* Highlighted Predicted Zone Inspection Cue */}
        {chartRows.length > 0 && lastForecastLabel && !isZoomedView && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-500/30 bg-blue-500/[0.07] px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {!hasInspectedZoom && (
                <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse shrink-0" />
              )}
              <span className="text-foreground/90 font-medium">
                Predicted <span className="font-data font-semibold">+1h to +24h</span> window highlighted on the right.
                Click the shaded predicted zone on the chart to inspect zoomed-in up/down variations.
              </span>
            </div>
            <button
              type="button"
              onClick={enterZoomedView}
              className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-500 font-semibold text-[11px] hover:bg-blue-500/25 transition-colors cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
              Inspect Zoomed Curve
            </button>
          </div>
        )}

        <div className={cn("h-[360px] w-full", !isZoomedView && lastForecastLabel && "cursor-pointer")}>
          {chartRows.length === 0 ? (
            loading ? (
              <div aria-busy="true" aria-label="Running Chronos inference" className="h-full flex flex-col justify-between gap-4 py-2">
                <div className="flex items-center justify-between">
                  <div aria-hidden="true" className="skeleton skeleton--text w-44" />
                  <div aria-hidden="true" className="skeleton skeleton--text-sm w-24" />
                </div>
                <div aria-hidden="true" className="skeleton skeleton--image flex-1 !aspect-auto" />
                <div className="flex gap-3">
                  <div aria-hidden="true" className="skeleton skeleton--text-sm w-1/3" />
                  <div aria-hidden="true" className="skeleton skeleton--text-sm w-1/4" />
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-3">
                <p className="type-card-title text-foreground">
                  Ready for On-Demand Forecasting
                </p>
                <p className="type-body-sm text-muted-foreground max-w-md">
                  Forecast models &amp; Gemini explanations only run when requested. Select a pair above and click Run Forecast to generate 24h quantile projections.
                </p>
                <button
                  type="button"
                  onClick={() => void runForecast(true)}
                  disabled={loading}
                  className="btn-gemini-glow h-10 px-5 text-xs"
                >
                  <span className="btn-gemini-glow-inner">
                    <Sparkles className="h-3.5 w-3.5" />
                    Run {compareMode ? "Chronos-2 vs Chronos-3" : selectedModel} Forecast
                  </span>
                </button>
              </div>
            )
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={displayedChartRows}
                margin={{ top: 14, right: 14, left: 6, bottom: 0 }}
                onClick={(state) => {
                  const lbl = typeof state?.activeLabel === "string" ? state.activeLabel : ""
                  if (!isZoomedView && (lbl.startsWith("+") || lbl === nowLabel)) {
                    enterZoomedView()
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={isZoomedView ? 16 : 28}
                />
                <YAxis
                  domain={
                    isZoomedView
                      ? [
                          (dataMin: number) => {
                            const span = Math.max(zoomedStats.max - zoomedStats.min, dataMin * 0.0005)
                            return dataMin - span * 0.16
                          },
                          (dataMax: number) => {
                            const span = Math.max(zoomedStats.max - zoomedStats.min, dataMax * 0.0005)
                            return dataMax + span * 0.16
                          },
                        ]
                      : ["auto", "auto"]
                  }
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={isZoomedView ? 78 : 68}
                  tickFormatter={(v: number) =>
                    isZoomedView
                      ? fmtPrice(v)
                      : v >= 1000
                      ? `$${(v / 1000).toFixed(1)}k`
                      : `$${v.toFixed(v < 1 ? 3 : 0)}`
                  }
                />
                <Tooltip content={<ForecastTooltip />} />
                {!isZoomedView && nowLabel && lastForecastLabel && (
                  <ReferenceArea
                    x1={nowLabel}
                    x2={lastForecastLabel}
                    fill={selectedModel === "chronos-3" && !compareMode ? "#f59e0b" : "#3b82f6"}
                    fillOpacity={!hasInspectedZoom ? 0.11 : 0.06}
                    stroke={selectedModel === "chronos-3" && !compareMode ? "#f59e0b" : "#3b82f6"}
                    strokeOpacity={0.35}
                    strokeDasharray="3 3"
                    ifOverflow="extendDomain"
                    label={{
                      value: "PREDICTED +24H (CLICK TO ZOOM)",
                      position: "insideTop",
                      fill: selectedModel === "chronos-3" && !compareMode ? "#d97706" : "#3b82f6",
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  />
                )}
                {nowLabel && (
                  <ReferenceLine
                    x={nowLabel}
                    stroke="hsl(var(--muted-foreground))"
                    strokeDasharray="4 4"
                    label={{
                      value: "NOW",
                      position: "top",
                      fill: "hsl(var(--muted-foreground))",
                      fontSize: 10,
                    }}
                  />
                )}

                {(!isZoomedView || showBandInZoom) && !compareMode && selectedModel === "chronos-2" && (
                  <Area
                    type="monotone"
                    dataKey="c2Band"
                    stroke="none"
                    fill="#3b82f6"
                    fillOpacity={0.14}
                    isAnimationActive={false}
                  />
                )}
                {(!isZoomedView || showBandInZoom) && !compareMode && selectedModel === "chronos-3" && (
                  <Area
                    type="monotone"
                    dataKey="c3Band"
                    stroke="none"
                    fill="#f59e0b"
                    fillOpacity={0.16}
                    isAnimationActive={false}
                  />
                )}

                {!isZoomedView && (
                  <Line
                    type="monotone"
                    dataKey="actual"
                    stroke="hsl(var(--foreground))"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
                {(compareMode || selectedModel === "chronos-2") && (
                  <Line
                    type="monotone"
                    dataKey="c2Median"
                    stroke="#3b82f6"
                    strokeWidth={isZoomedView ? 2.5 : 2.25}
                    strokeDasharray={isZoomedView ? undefined : "5 4"}
                    dot={isZoomedView ? { r: 3, fill: "#3b82f6", strokeWidth: 0 } : false}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                )}
                {(compareMode || selectedModel === "chronos-3") && (
                  <Line
                    type="monotone"
                    dataKey="c3Median"
                    stroke="#f59e0b"
                    strokeWidth={isZoomedView ? 2.5 : 2.25}
                    strokeDasharray={isZoomedView ? undefined : "5 4"}
                    dot={isZoomedView ? { r: 3, fill: "#f59e0b", strokeWidth: 0 } : false}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Gemini Interpretation + Model Attribution Grid */}
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          {((compareMode && compareData?.geminiComparison) ||
            (!compareMode && singleData?.geminiInterpretation) ||
            (compareMode && compareData?.geminiError) ||
            (!compareMode && singleData?.geminiError)) ? (
            <AiAnalysisPanel
              title="Gemini Forecast Interpretation"
              subtitle="Concise context explanation of Chronos quantiles + PELT regime"
              audienceLevel={experienceLevel}
              autoFocus={shouldFocusOutput}
              badge={
                (compareMode ? compareData?.geminiAvailable : singleData?.geminiAvailable)
                  ? "Gemini Active"
                  : "Interpretation Unavailable"
              }
              markdown={
                (compareMode ? compareData?.geminiComparison : singleData?.geminiInterpretation) ||
                undefined
              }
              error={
                !(compareMode ? compareData?.geminiComparison : singleData?.geminiInterpretation)
                  ? (compareMode ? compareData?.geminiError : singleData?.geminiError) || null
                  : null
              }
              sections={
                activeRegime
                  ? [
                      {
                        title: `PELT Market Regime (${activeRegime.regime.toUpperCase()})`,
                        text: activeRegime.summary,
                        tone:
                          activeRegime.regime === "bull"
                            ? "positive"
                            : activeRegime.regime === "bear"
                            ? "negative"
                            : "warning",
                      },
                    ]
                  : undefined
              }
            />
          ) : (
            <div className="surface-card p-6 h-full flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="type-card-title flex items-center gap-2">
                    <Sparkles className="ai-sparkle-icon h-4 w-4 text-cyan-400" />
                    Gemini Forecast Interpretation
                  </h3>
                  <span className="type-meta text-muted-foreground">On-Demand</span>
                </div>
                <p className="type-body-sm text-muted-foreground">
                  {compareMode && compareData
                    ? "Chronos-2 vs Chronos-3 numbers are ready. Click below if you want a concise Gemini takeaway."
                    : !compareMode && singleData
                    ? "Chronos numerical projections are ready. Click below if you want a concise Gemini takeaway."
                    : "Run a forecast first, then click Explain with Gemini when you want an interpretation."}
                </p>
              </div>

              {activeRegime && (
                <div className="surface-inset p-4 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground uppercase">
                    PELT ({activeRegime.regime}):{" "}
                  </span>
                  {activeRegime.summary}
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={explainWithGemini}
                  disabled={
                    explainingGemini ||
                    (compareMode ? !compareData : !singleData)
                  }
                  data-loading={explainingGemini}
                  className="btn-gemini-glow h-10 px-5 text-xs disabled:opacity-45"
                >
                  <span className="btn-gemini-glow-inner">
                    {explainingGemini ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {explainingGemini ? "Generating Takeaway…" : "Explain Forecast with Gemini"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Model Info & Attribution */}
        <div className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-muted-foreground" />
            <h3 className="type-card-title">Model Architecture &amp; Attribution</h3>
          </div>

          <div className="space-y-3">
            <div className="surface-inset p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-foreground">Amazon Chronos-2</span>
                <span className="font-data text-xs font-medium text-blue-500">~120M params</span>
              </div>
              <p className="type-body-sm text-muted-foreground">
                Pretrained encoder-only time-series foundation model (
                <span className="font-data text-foreground/90">amazon/chronos-2</span>) with covariate support.
              </p>
            </div>

            <div className="surface-inset p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-foreground">Amazon Chronos-3</span>
                <span className="font-data text-xs font-medium text-amber-500">~25M (tiny)</span>
              </div>
              <p className="type-body-sm text-muted-foreground">
                Pretrained 3rd-generation Chronos foundation model (
                <span className="font-data text-foreground/90">amazon/chronos-3-tiny</span>) optimized for low-latency CPU/edge inference.
              </p>
            </div>

            <p className="type-meta leading-relaxed pt-1">
              Chronos-2 and Chronos-3 are pretrained foundation models developed by Amazon. SYNAPSE 2.0 contributes the Binance OHLCV pipeline, PELT regime detection, rolling-origin evaluation, visualization, and Gemini interpretation.
            </p>
          </div>
        </div>
      </div>

      {/* Historical Rolling-Origin Evaluation */}
      {(primaryEval || secondaryEval) && (
        <div className="surface-card overflow-hidden">
          <div className="px-6 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-sm">
                Historical Rolling-Origin Evaluation ({primaryEval?.windowsEvaluated} × 24h Windows)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Strict out-of-sample walk-forward evaluation on identical Binance 1h candles (zero future leakage)
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              Context: 168h · Horizon: 24h
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="text-left px-6 py-3 font-medium">Model</th>
                  <th className="text-right px-5 py-3 font-medium">MAE</th>
                  <th className="text-right px-5 py-3 font-medium">RMSE</th>
                  <th className="text-right px-5 py-3 font-medium">MAPE</th>
                  <th className="text-right px-5 py-3 font-medium">wQL</th>
                  <th className="text-right px-5 py-3 font-medium">Dir. Accuracy</th>
                  <th className="text-right px-5 py-3 font-medium">80% Coverage</th>
                  <th className="text-right px-6 py-3 font-medium">Avg Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 tabular-nums font-mono">
                {[primaryEval, secondaryEval].filter(Boolean).map((ev) => (
                  <tr key={ev!.modelKey} className="hover:bg-secondary/40 transition-colors">
                    <td className="px-6 py-3.5 font-sans font-semibold text-foreground">
                      {ev!.modelKey === "chronos-2" ? "Chronos-2 (120M)" : "Chronos-3 (Tiny)"}
                    </td>
                    <td className="px-5 py-3.5 text-right">{fmtPrice(ev!.mae)}</td>
                    <td className="px-5 py-3.5 text-right">{fmtPrice(ev!.rmse)}</td>
                    <td className="px-5 py-3.5 text-right">{ev!.mapePct.toFixed(2)}%</td>
                    <td className="px-5 py-3.5 text-right">{ev!.weightedQuantileLoss.toFixed(4)}</td>
                    <td className="px-5 py-3.5 text-right font-semibold">
                      {ev!.directionalAccuracyPct.toFixed(1)}%
                    </td>
                    <td className="px-5 py-3.5 text-right">{ev!.intervalCoveragePct.toFixed(1)}%</td>
                    <td className="px-6 py-3.5 text-right">{ev!.avgLatencyMs.toFixed(0)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
