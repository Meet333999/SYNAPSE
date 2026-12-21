"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import {
  Plus,
  Trash2,
  Edit3,
  Sparkles,
  Zap,
  Target,
  Loader2,
  PieChart as PieIcon,
  RefreshCw,
  PackageOpen,
  Download,
  FileText,
} from "lucide-react"
import { AiAnalysisPanel } from "@/components/ai/AiAnalysisPanel"
import { AskAiTriggerButton, ContextualAskAiDrawer } from "@/components/ai/ContextualAskAi"
import { CryptoPredictionCard } from "@/components/ai/CryptoPredictionCard"
import { ContentListSkeleton } from "@/components/skeletons"
import {
  analyzePortfolioWithFallbackAction,
  getPredictionAction,
  getInvestmentPlanAction,
  type PortfolioAnalysisResult,
  type InvestmentPlanResult,
  type ForecastResult,
  type ModelChoice,
} from "@/app/actions"
import { PortfolioDonutChart } from "@/components/portfolio-donut"
import { exportPortfolioCSV, exportPortfolioPDF } from "@/lib/export-portfolio"
import { useAuth } from "@/context/AuthContext"
import { useNotifications } from "@/hooks/useNotifications"
import { db } from "@/lib/firebase"
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "firebase/firestore"
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from "recharts"
import { cn } from "@/lib/utils"

interface Asset {
  id: string
  symbol: string
  name: string
  quantity: number
  buyPrice: number
  currentPrice: number
  createdAt?: unknown
}

const SUPPORTED_COINS: Record<string, string> = {
  BTC: "Bitcoin", ETH: "Ethereum", BNB: "BNB", SOL: "Solana",
  XRP: "XRP", DOGE: "Dogecoin", ADA: "Cardano", AVAX: "Avalanche",
  DOT: "Polkadot", MATIC: "Polygon", LINK: "Chainlink", LTC: "Litecoin",
}

const CHART_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4", "#f43f5e", "#64748b"]

function formatUSD(n: number) {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function TrendBadge({ type }: { type: string }) {
  const normalized = type?.toUpperCase()
  const cls =
    normalized === "BULLISH"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
      : normalized === "BEARISH"
      ? "border-rose-500/30 bg-rose-500/10 text-rose-500"
      : "border-amber-500/30 bg-amber-500/10 text-amber-500"
  return (
    <span className={cn("px-2 py-0.5 rounded-full text-[11px] font-mono font-bold border", cls)}>
      {normalized || "NEUTRAL"}
    </span>
  )
}

async function fetchLivePrice(symbol: string): Promise<number> {
  try {
    const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}USDT`)
    const data = await res.json()
    return parseFloat(data.price) || 0
  } catch {
    return 0
  }
}

export default function PortfolioPage() {
  const { user, experienceLevel } = useAuth()
  const { checkConcentrationAlert } = useNotifications()

  const [assets, setAssets] = useState<Asset[]>([])
  const [loadingAssets, setLoadingAssets] = useState(true)
  const [refreshingPrices, setRefreshingPrices] = useState(false)
  const [firestoreError, setFirestoreError] = useState<string | null>(null)

  const [showDialog, setShowDialog] = useState(false)
  const [editAsset, setEditAsset] = useState<Asset | null>(null)
  const [form, setForm] = useState({ symbol: "BTC", quantity: "", buyPrice: "" })
  const [saving, setSaving] = useState(false)

  const [forecastModel, setForecastModel] = useState<ModelChoice>("chronos-2")
  const [analysis, setAnalysis] = useState<PortfolioAnalysisResult | string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisFromCache, setAnalysisFromCache] = useState(false)
  const [predictions, setPredictions] = useState<Record<string, ForecastResult>>({})
  const [predicting, setPredicting] = useState<string | null>(null)
  const [lastPredictedSymbol, setLastPredictedSymbol] = useState<string | null>(null)
  const predictionsRef = useRef<HTMLDivElement>(null)
  const planRef = useRef<HTMLDivElement>(null)

  const [showPlanner, setShowPlanner] = useState(false)
  const [planForm, setPlanForm] = useState({ budget: "", risk: "Moderate", duration: "6 months" })
  const [plan, setPlan] = useState<InvestmentPlanResult | string | null>(null)
  const [planFromCache, setPlanFromCache] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [planAskOpen, setPlanAskOpen] = useState(false)
  const [planAskBusy, setPlanAskBusy] = useState(false)

  useEffect(() => {
    if (!user) return
    const q = query(collection(db, "users", user.uid, "portfolio"), orderBy("createdAt", "asc"))
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const raw = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Asset))
        setAssets(raw)
        setLoadingAssets(false)
        setFirestoreError(null)
      },
      () => {
        setFirestoreError("Could not read portfolio from Firestore.")
        setLoadingAssets(false)
      }
    )
    return unsub
  }, [user])

  // Check portfolio concentration alerts when holdings update
  useEffect(() => {
    if (assets.length < 2) return
    checkConcentrationAlert(
      assets.map((a) => ({
        symbol: a.symbol,
        value: a.quantity * (a.currentPrice || a.buyPrice),
      }))
    )
  }, [assets, checkConcentrationAlert])

  const refreshPrices = useCallback(async () => {
    if (!user || assets.length === 0) return
    setRefreshingPrices(true)
    try {
      await Promise.all(
        assets.map(async (asset) => {
          const price = await fetchLivePrice(asset.symbol)
          if (price > 0) {
            await updateDoc(doc(db, "users", user.uid, "portfolio", asset.id), { currentPrice: price })
          }
        })
      )
      sessionStorage.setItem("portfolioRefreshTime", Date.now().toString())
    } finally {
      setRefreshingPrices(false)
    }
  }, [user, assets])

  useEffect(() => {
    if (!loadingAssets && assets.length > 0) {
      const lastRefresh = sessionStorage.getItem("portfolioRefreshTime")
      if (!lastRefresh || Date.now() - parseInt(lastRefresh, 10) > 60000) {
        refreshPrices()
      }
      const interval = setInterval(refreshPrices, 30000)
      return () => clearInterval(interval)
    }
  }, [loadingAssets]) // eslint-disable-line

  const openAdd = () => {
    setEditAsset(null)
    setForm({ symbol: "BTC", quantity: "", buyPrice: "" })
    setShowDialog(true)
  }

  const openEdit = (a: Asset) => {
    setEditAsset(a)
    setForm({ symbol: a.symbol, quantity: String(a.quantity), buyPrice: String(a.buyPrice) })
    setShowDialog(true)
  }

  const handleSave = async () => {
    if (!user || !form.quantity || !form.buyPrice) return
    setSaving(true)
    setFirestoreError(null)
    try {
      const sym = form.symbol.toUpperCase()
      const name = SUPPORTED_COINS[sym] ?? sym
      const currentPrice = (await fetchLivePrice(sym)) || parseFloat(form.buyPrice)
      if (editAsset) {
        await updateDoc(doc(db, "users", user.uid, "portfolio", editAsset.id), {
          symbol: sym,
          name,
          quantity: parseFloat(form.quantity),
          buyPrice: parseFloat(form.buyPrice),
          currentPrice,
        })
      } else {
        await addDoc(collection(db, "users", user.uid, "portfolio"), {
          symbol: sym,
          name,
          quantity: parseFloat(form.quantity),
          buyPrice: parseFloat(form.buyPrice),
          currentPrice,
          createdAt: serverTimestamp(),
        })
      }
      setShowDialog(false)
      setEditAsset(null)
    } catch {
      setFirestoreError("Failed to save holding to Firestore. Your changes were not saved.")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!user) return
    try {
      await deleteDoc(doc(db, "users", user.uid, "portfolio", id))
    } catch {
      setFirestoreError("Failed to delete holding from Firestore.")
    }
  }

  const handleAnalyze = async () => {
    setAnalyzing(true)
    setAnalysisFromCache(false)
    const totalVal = assets.reduce((s, x) => s + x.quantity * (x.currentPrice || x.buyPrice), 0)
    const data = assets.map((a) => ({
      symbol: a.symbol,
      quantity: a.quantity,
      avgBuy: a.buyPrice,
      currentPrice: a.currentPrice,
      pnlPct: (((a.currentPrice - a.buyPrice) / a.buyPrice) * 100).toFixed(2) + "%",
      allocation:
        totalVal > 0 ? (((a.quantity * a.currentPrice) / totalVal) * 100).toFixed(1) + "%" : "0%",
    }))
    const result = await analyzePortfolioWithFallbackAction(data, user?.uid, experienceLevel)
    if (typeof result !== "string" && result.fromCache) {
      setAnalysisFromCache(true)
    }
    setAnalysis(result)
    setAnalyzing(false)
  }

  const handlePredict = async (asset: Asset) => {
    setPredicting(asset.symbol)
    const result = await getPredictionAction(
      asset.symbol,
      asset.currentPrice,
      forecastModel,
      experienceLevel
    )
    setPredictions((prev) => ({ ...prev, [asset.symbol]: result }))
    setLastPredictedSymbol(asset.symbol)
    setPredicting(null)
    window.setTimeout(() => {
      predictionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }, 80)
  }

  const handlePlan = async () => {
    if (!planForm.budget) return
    setPlanning(true)
    setPlanFromCache(false)
    const result = await getInvestmentPlanAction(
      parseFloat(planForm.budget),
      planForm.risk,
      planForm.duration,
      user?.uid,
      experienceLevel
    )
    if (typeof result !== "string" && result.fromCache) {
      setPlanFromCache(true)
    }
    setPlan(result)
    setPlanning(false)
    window.setTimeout(() => {
      planRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }, 80)
  }

  const totalInvested = assets.reduce((s, a) => s + a.quantity * a.buyPrice, 0)
  const totalCurrent = assets.reduce((s, a) => s + a.quantity * (a.currentPrice || a.buyPrice), 0)
  const totalPnL = totalCurrent - totalInvested
  const pnlPct = totalInvested > 0 ? (totalPnL / totalInvested) * 100 : 0
  const sortedByPnl = [...assets].sort((a, b) => {
    const pA = ((a.currentPrice || a.buyPrice) - a.buyPrice) / a.buyPrice
    const pB = ((b.currentPrice || b.buyPrice) - b.buyPrice) / b.buyPrice
    return pB - pA
  })
  const best = sortedByPnl[0]
  const worst = sortedByPnl[sortedByPnl.length - 1]

  if (loadingAssets) {
    return (
      <div aria-busy="true" aria-label="Loading Firestore portfolio" className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card p-5 space-y-3">
              <div aria-hidden="true" className="skeleton skeleton--text-sm w-24" />
              <div aria-hidden="true" className="skeleton skeleton--text h-7 w-32" />
            </div>
          ))}
        </div>
        <div className="surface-card px-5 py-2">
          <ContentListSkeleton rows={4} />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {firestoreError && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
          {firestoreError}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="surface-hero p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70">
            Portfolio Value
          </p>
          <p className="text-2xl font-mono font-bold mt-2">{formatUSD(totalCurrent)}</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Total Invested
          </p>
          <p className="text-2xl font-mono font-bold mt-2">{formatUSD(totalInvested)}</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Unrealized P&amp;L
          </p>
          <p className={cn("text-2xl font-mono font-bold mt-2", totalPnL >= 0 ? "text-emerald-500" : "text-rose-500")}>
            {totalPnL >= 0 ? "+" : ""}
            {formatUSD(totalPnL)}
          </p>
        </div>
        <div className="surface-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Total Return
          </p>
          <p className={cn("text-2xl font-mono font-bold mt-2", pnlPct >= 0 ? "text-emerald-500" : "text-rose-500")}>
            {pnlPct >= 0 ? "+" : ""}
            {pnlPct.toFixed(2)}%
          </p>
        </div>
      </div>

      {/* Allocation + Export */}
      {assets.length > 0 && (
        <div className="grid md:grid-cols-12 gap-5">
          <div className="md:col-span-7">
            <PortfolioDonutChart assets={assets} />
          </div>
          <div className="md:col-span-5 surface-card p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-semibold text-sm">Export &amp; Reporting</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Download live holdings valuation &amp; P&amp;L statements
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                onClick={() => exportPortfolioCSV(assets)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-border hover:bg-secondary/60 text-left text-xs transition-colors"
              >
                <Download className="h-4 w-4 text-emerald-500 shrink-0" />
                <div>
                  <p className="font-semibold text-foreground">Export CSV Ledger</p>
                  <p className="text-muted-foreground">Spreadsheet-ready columns</p>
                </div>
              </button>
              <button
                onClick={() => exportPortfolioPDF(assets)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-border hover:bg-secondary/60 text-left text-xs transition-colors"
              >
                <FileText className="h-4 w-4 text-blue-500 shrink-0" />
                <div>
                  <p className="font-semibold text-foreground">Export Printable PDF Report</p>
                  <p className="text-muted-foreground">Formatted holdings breakdown</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Best / Worst */}
      {assets.length >= 2 && (
        <div className="grid sm:grid-cols-2 gap-4 tabular-nums">
          <div className="surface-card p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Top Performer
              </p>
              <p className="font-bold text-sm mt-1">
                {best.symbol} · {best.name}
              </p>
            </div>
            <span className="font-mono font-bold text-sm text-emerald-500">
              +{((((best.currentPrice || best.buyPrice) - best.buyPrice) / best.buyPrice) * 100).toFixed(2)}%
            </span>
          </div>
          <div className="surface-card p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Lagging Position
              </p>
              <p className="font-bold text-sm mt-1">
                {worst.symbol} · {worst.name}
              </p>
            </div>
            <span className="font-mono font-bold text-sm text-rose-500">
              {((((worst.currentPrice || worst.buyPrice) - worst.buyPrice) / worst.buyPrice) * 100).toFixed(2)}%
            </span>
          </div>
        </div>
      )}

      {/* Holdings Table */}
      <div className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <PieIcon className="h-4 w-4 text-muted-foreground" /> Holdings
            <span className="text-xs font-mono text-muted-foreground font-normal">
              ({assets.length})
            </span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={forecastModel}
              onChange={(e) => setForecastModel(e.target.value as ModelChoice)}
              className="h-9 px-3 rounded-full bg-secondary border border-border text-xs font-semibold"
              title="Select forecasting model for asset predictions"
            >
              <option value="chronos-2">Model: Chronos-2</option>
              <option value="chronos-3">Model: Chronos-3</option>
            </select>
            <button
              onClick={refreshPrices}
              disabled={refreshingPrices}
              className="h-9 px-3 rounded-full border border-border text-xs font-medium hover:bg-secondary flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshingPrices && "animate-spin")} />
              Refresh
            </button>
            <button
              onClick={handleAnalyze}
              disabled={analyzing || assets.length === 0}
              data-loading={analyzing}
              className="btn-gemini-glow h-9 px-3.5 text-xs disabled:opacity-50"
            >
              <span className="btn-gemini-glow-inner">
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Gemini Review
              </span>
            </button>
            <button onClick={openAdd} className="btn-ink h-9 px-4 text-xs flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" /> Add Asset
            </button>
          </div>
        </div>

        {assets.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <PackageOpen className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-semibold">No portfolio holdings yet</p>
            <button onClick={openAdd} className="btn-ink px-5 py-2 text-xs inline-flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" /> Add Your First Asset
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground border-b border-border">
                  {["Asset", "Qty", "Avg. Buy", "Live Spot", "Value", "P&L", "Return", "Forecast", ""].map((h) => (
                    <th key={h} className="text-left px-5 py-3 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 tabular-nums">
                {assets.map((asset) => {
                  const cur = asset.currentPrice || asset.buyPrice
                  const pnl = (cur - asset.buyPrice) * asset.quantity
                  const pnlP = ((cur - asset.buyPrice) / asset.buyPrice) * 100
                  const pred = predictions[asset.symbol]
                  return (
                    <tr key={asset.id} className="hover:bg-secondary/35 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-7 w-7 rounded-full bg-secondary border border-border flex items-center justify-center text-xs font-bold">
                            {asset.symbol[0]}
                          </div>
                          <div>
                            <p className="font-semibold text-sm">{asset.symbol}</p>
                            <p className="text-[11px] text-muted-foreground">{asset.name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs">{asset.quantity}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">
                        {formatUSD(asset.buyPrice)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold">{formatUSD(cur)}</td>
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold">
                        {formatUSD(asset.quantity * cur)}
                      </td>
                      <td className={cn("px-5 py-3.5 font-mono text-xs font-semibold", pnl >= 0 ? "text-emerald-500" : "text-rose-500")}>
                        {pnl >= 0 ? "+" : ""}
                        {formatUSD(pnl)}
                      </td>
                      <td className={cn("px-5 py-3.5 font-mono text-xs font-bold", pnlP >= 0 ? "text-emerald-500" : "text-rose-500")}>
                        {pnlP >= 0 ? "+" : ""}
                        {pnlP.toFixed(2)}%
                      </td>
                      <td className="px-5 py-3.5">
                        {pred ? (
                          <div className="flex items-center gap-1.5">
                            <TrendBadge type={pred.trend} />
                            <span className="text-[10px] font-mono text-muted-foreground">{pred.model}</span>
                          </div>
                        ) : (
                          <button
                            onClick={() => handlePredict(asset)}
                            disabled={predicting === asset.symbol}
                            data-loading={predicting === asset.symbol}
                            className="btn-gemini-glow h-7 px-3 text-[11px] disabled:opacity-50"
                          >
                            <span className="btn-gemini-glow-inner">
                              {predicting === asset.symbol ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Zap className="h-3 w-3" />
                              )}
                              Predict
                            </span>
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex gap-1">
                          <button
                            onClick={() => openEdit(asset)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"
                            aria-label="Edit asset"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(asset.id)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                            aria-label="Delete asset"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Gemini Portfolio Analysis */}
      {analysis && (
        typeof analysis === "string" ? (
          <AiAnalysisPanel
            title="Gemini Portfolio Risk Review"
            subtitle="Centralized Gemini risk diagnostics"
            error={analysis}
            onClose={() => setAnalysis(null)}
          />
        ) : (
          <AiAnalysisPanel
            title="Gemini Portfolio Risk Review"
            subtitle="Centralized Gemini portfolio assessment & concentration risk"
            audienceLevel={experienceLevel}
            fromCache={analysisFromCache}
            summary={analysis.analysis}
            sections={[
              {
                title: "Key Insights",
                items: analysis.key_insights,
                tone: "positive",
              },
              {
                title: "Actionable Suggestions",
                items: analysis.suggestions,
                tone: "neutral",
              },
            ]}
            onClose={() => setAnalysis(null)}
          />
        )
      )}

      {/* Chronos Predictions Cards */}
      {Object.keys(predictions).length > 0 && (
        <div ref={predictionsRef} className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="type-section-title flex items-center gap-2">
              <Zap className="h-4 w-4 text-blue-500" /> Chronos 24-Hour Asset Forecasts
            </h3>
            <span className="type-meta">
              Pretrained Amazon Chronos quantiles + PELT regime + Gemini read
            </span>
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            {Object.values(predictions).map((pred) => (
              <CryptoPredictionCard
                key={pred.symbol}
                symbol={pred.symbol}
                modelLabel={pred.model}
                modelAttribution={pred.modelAttribution}
                currentPrice={pred.currentPrice}
                targetPrice={parseFloat(pred.targetPrice)}
                expectedChangePct={pred.expectedChangePct}
                direction={pred.trend}
                confidencePct={pred.confidence}
                quantiles={pred.quantiles}
                rawPredictions={pred.rawPredictions}
                regime={pred.regime}
                interpretation={pred.reasoning || pred.validationReason}
                geminiAvailable={pred.geminiAvailable}
                geminiError={pred.geminiError}
                stale={pred.stale}
                fromCache={pred.fromCache}
                generatedAt={pred.timestamp}
                focused={lastPredictedSymbol === pred.symbol}
              />
            ))}
          </div>
        </div>
      )}

      {/* Gemini Investment Planner */}
      <div className="surface-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-semibold text-sm">AI Investment Planner</h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">
              Gemini
            </span>
          </div>
          <button
            onClick={() => setShowPlanner((s) => !s)}
            className="text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            {showPlanner ? "Collapse ▲" : "Expand ▼"}
          </button>
        </div>

        {showPlanner && (
          <div className="p-5 space-y-4">
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Budget (USD)</label>
                <input
                  type="number"
                  value={planForm.budget}
                  onChange={(e) => setPlanForm((p) => ({ ...p, budget: e.target.value }))}
                  placeholder="5000"
                  className="mt-1.5 w-full h-10 px-3 rounded-xl bg-secondary border border-border text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Risk Tolerance</label>
                <select
                  value={planForm.risk}
                  onChange={(e) => setPlanForm((p) => ({ ...p, risk: e.target.value }))}
                  className="mt-1.5 w-full h-10 px-3 rounded-xl bg-secondary border border-border text-sm"
                >
                  {["Low", "Moderate", "High", "Aggressive"].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Horizon</label>
                <select
                  value={planForm.duration}
                  onChange={(e) => setPlanForm((p) => ({ ...p, duration: e.target.value }))}
                  className="mt-1.5 w-full h-10 px-3 rounded-xl bg-secondary border border-border text-sm"
                >
                  {["1 month", "3 months", "6 months", "1 year", "2+ years"].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={handlePlan}
              disabled={planning || !planForm.budget}
              data-loading={planning}
              className="btn-gemini-glow h-10 px-5 text-xs disabled:opacity-50"
            >
              <span className="btn-gemini-glow-inner">
                {planning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Generate Allocation Plan
              </span>
            </button>

            {plan && (
              typeof plan === "string" ? (
                <AiAnalysisPanel
                  title="AI Investment Allocation Plan"
                  audienceLevel={experienceLevel}
                  error={plan}
                  onClose={() => setPlan(null)}
                />
              ) : (
                <div
                  ref={planRef}
                  className="surface-card ai-output-card ai-output-focus p-5 space-y-4"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="type-card-title">
                      Proposed Allocation {planFromCache ? "(Cached today)" : ""}
                    </span>
                    <AskAiTriggerButton
                      compact
                      open={planAskOpen}
                      loading={planAskBusy}
                      onClick={() => setPlanAskOpen((o) => !o)}
                    />
                  </div>

                  <ContextualAskAiDrawer
                    key={`${plan.strategy.slice(0, 40)}_${planForm.budget}_${planForm.risk}`}
                    open={planAskOpen}
                    title="Proposed Portfolio Allocation Plan"
                    contextSummary={[
                      `Budget: $${planForm.budget}, Risk: ${planForm.risk}, Horizon: ${planForm.duration}`,
                      `Allocation: ${plan.allocation?.map((a) => `${a.coin} ${a.percentage}%`).join(", ")}`,
                      `Strategy: ${plan.strategy}`,
                      `Entry Plan: ${plan.entry_plan}`,
                      `Exit Plan: ${plan.exit_plan}`,
                      `Risk Management: ${plan.risk_management}`,
                    ].join("\n")}
                    audienceLevel={experienceLevel}
                    onBusyChange={setPlanAskBusy}
                    className="rounded-xl border border-border px-4 py-3.5"
                  />

                  {plan.allocation?.length > 0 && (
                    <div className="h-[220px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={plan.allocation.map((a) => ({ name: a.coin, value: a.percentage }))}
                            cx="50%"
                            cy="50%"
                            outerRadius={78}
                            dataKey="value"
                          >
                            {plan.allocation.map((_, i) => (
                              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    {[
                      { label: "Strategy", val: plan.strategy },
                      { label: "Entry Plan", val: plan.entry_plan },
                      { label: "Exit Plan", val: plan.exit_plan },
                      { label: "Risk Management", val: plan.risk_management },
                    ].map((b) => (
                      <div key={b.label} className="rounded-xl border border-border bg-card p-4">
                        <p className="type-card-label mb-1.5">{b.label}</p>
                        <p className="type-body-sm text-foreground/85">{b.val}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Asset Modal */}
      {showDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs px-4">
          <div className="surface-card p-6 w-full max-w-sm space-y-4 animate-page-in">
            <h3 className="font-bold text-base">{editAsset ? "Edit Holding" : "Add Holding"}</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Symbol</label>
                <select
                  value={form.symbol}
                  onChange={(e) => setForm((p) => ({ ...p, symbol: e.target.value }))}
                  disabled={!!editAsset}
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-secondary border border-border text-sm disabled:opacity-50"
                >
                  {Object.entries(SUPPORTED_COINS).map(([sym, name]) => (
                    <option key={sym} value={sym}>
                      {sym} — {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Quantity</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.quantity}
                  onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
                  placeholder="0.5"
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-secondary border border-border text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Average Buy Price (USD)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.buyPrice}
                  onChange={(e) => setForm((p) => ({ ...p, buyPrice: e.target.value }))}
                  placeholder="45000"
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-secondary border border-border text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                onClick={() => {
                  setShowDialog(false)
                  setEditAsset(null)
                }}
                disabled={saving}
                className="flex-1 h-10 rounded-full border border-border text-xs font-semibold hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.quantity || !form.buyPrice}
                className="btn-ink flex-1 h-10 text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editAsset ? "Update" : "Add Holding"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
