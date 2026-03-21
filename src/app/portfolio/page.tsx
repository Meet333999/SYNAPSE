"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Plus, Trash2, Edit3, TrendingUp, TrendingDown,
  Brain, Zap, Target, Loader2, PieChart as PieIcon, RefreshCw,
  PackageOpen, Download, FileText, ShieldAlert, CheckCircle2,
  AlertTriangle, ChevronRight, XCircle, ChevronDown, ChevronUp, BarChart2
} from "lucide-react"
import {
  analyzePortfolioWithFallbackAction,
  getPredictionAction,
  getInvestmentPlanAction,
  type PortfolioAnalysisResult,
  type InvestmentPlanResult,
  type ForecastResult,
} from "@/app/actions"
import { PortfolioDonutChart } from "@/components/portfolio-donut"
import { exportPortfolioCSV, exportPortfolioPDF } from "@/lib/export-portfolio"
import { useAuth } from "@/context/AuthContext"
import { db } from "@/lib/firebase"
import {
  collection, addDoc, updateDoc, deleteDoc,
  doc, onSnapshot, query, orderBy, serverTimestamp,
} from "firebase/firestore"
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer
} from "recharts"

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
  BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", BNB: "BNB",
  ADA: "Cardano", XRP: "XRP", DOT: "Polkadot", AVAX: "Avalanche",
  DOGE: "Dogecoin", MATIC: "Polygon", LINK: "Chainlink", LTC: "Litecoin",
}

const CHART_COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#22c55e", "#ef4444", "#06b6d4", "#e879f9", "#84cc16"]

function formatUSD(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function RiskBadge({ level }: { level: "low" | "medium" | "high" }) {
  const map = {
    low: "bg-green-500/15 text-green-400 border-green-500/30",
    medium: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
    high: "bg-red-500/15 text-red-400 border-red-500/30",
  }
  const icons = {
    low: <CheckCircle2 className="h-3 w-3" />,
    medium: <AlertTriangle className="h-3 w-3" />,
    high: <XCircle className="h-3 w-3" />,
  }
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${map[level]}`}>
      {icons[level]} {level.charAt(0).toUpperCase() + level.slice(1)} Risk
    </span>
  )
}

function TrendBadge({ type }: { type: string }) {
  const normalized = type?.toUpperCase()
  const map: Record<string, string> = {
    BULLISH: "bg-green-500/15 text-green-400 border-green-500/30",
    BEARISH: "bg-red-500/15 text-red-400 border-red-500/30",
    NEUTRAL: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  }
  const cls = map[normalized] || map.NEUTRAL
  return <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${cls}`}>{normalized || "NEUTRAL"}</span>
}

function ModelBadge({ status }: { status?: string }) {
  if (status === "valid") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-green-500/10 border border-green-500/30 text-green-400">
        ✅ Model Verified
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-yellow-500/10 border border-yellow-500/30 text-yellow-400">
      ⚠️ LLM Override
    </span>
  )
}

async function fetchLivePrice(symbol: string): Promise<number> {
  try {
    const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}USDT`)
    const data = await res.json()
    return parseFloat(data.price)
  } catch {
    return 0
  }
}

// ── Portfolio Analysis Panel ──────────────────────────────────────────────────
function PortfolioAnalysisPanel({ data }: { data: PortfolioAnalysisResult }) {
  return (
    <div className="rounded-2xl border border-purple-200 dark:border-purple-500/30 p-6 space-y-5 bg-purple-50 dark:bg-purple-500/10">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Brain className="h-5 w-5 text-purple-600 dark:text-purple-400" />
          <h3 className="font-semibold text-purple-800 dark:text-purple-300">Deep AI Portfolio Analysis</h3>
          <span className="text-xs text-muted-foreground border border-border px-2 py-0.5 rounded-full bg-white dark:bg-transparent">
            Hybrid AI (Gemini / Local)
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Confidence: {data.confidence}</span>
        </div>
      </div>

      {/* Analysis */}
      <div className="rounded-xl bg-white dark:bg-secondary/30 border border-purple-100 dark:border-border/40 p-4 shadow-sm dark:shadow-none">
        <p className="text-xs font-semibold text-muted-foreground mb-1 flex items-center gap-1.5">
          <CheckCircle2 className="h-3 w-3 text-blue-600 dark:text-blue-400" /> Deep Analysis
        </p>
        <p className="text-sm text-foreground leading-relaxed">{data.analysis}</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        {/* Key Insights */}
        <div className="rounded-xl bg-blue-50 dark:bg-blue-500/5 border border-blue-200 dark:border-blue-500/20 p-4 shadow-sm dark:shadow-none">
          <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-2 flex items-center gap-1.5">
            <Target className="h-3 w-3" /> Key Insights
          </p>
          <ul className="space-y-1.5">
            {data.key_insights?.map((insight, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                <span className="text-blue-600 dark:text-blue-400 mt-0.5">•</span> {insight}
              </li>
            ))}
          </ul>
        </div>

        {/* Suggestions */}
        <div className="rounded-xl bg-green-50 dark:bg-green-500/5 border border-green-200 dark:border-green-500/20 p-4 shadow-sm dark:shadow-none">
          <p className="text-xs font-semibold text-green-700 dark:text-green-400 mb-2 flex items-center gap-1.5">
            <ChevronRight className="h-3 w-3" /> Suggestions
          </p>
          <ul className="space-y-1.5">
            {data.suggestions?.map((rec, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                <span className="text-green-600 dark:text-green-400 font-bold">{i + 1}.</span> {rec}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

// ── Investment Plan Panel ─────────────────────────────────────────────────────
const PlanTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ name: string; value: number; payload: { percentage: number } }> }) => {
  if (active && payload?.[0]) {
    return (
      <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xl text-xs">
        <p className="font-bold">{payload[0].name}</p>
        <p className="text-muted-foreground">{payload[0].payload.percentage}%</p>
      </div>
    )
  }
  return null
}

function InvestmentPlanPanel({ plan }: { plan: InvestmentPlanResult }) {
  const pieData = plan.allocation?.map((a) => ({ name: a.coin, value: a.percentage, percentage: a.percentage })) || []

  return (
    <div className="rounded-xl border border-blue-200 dark:border-blue-500/20 bg-blue-50 dark:bg-blue-600/5 p-5 space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">Investment Plan</p>
        <span className="text-xs text-muted-foreground">Confidence: {plan.confidence}</span>
      </div>

      {/* Pie Chart */}
      {pieData.length > 0 && (
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={(entry: unknown) => { const e = entry as { name: string; percentage: number }; return `${e.name} ${e.percentage}%` }} labelLine={false}>
                {pieData.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<PlanTooltip />} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Strategy Cards */}
      <div className="grid sm:grid-cols-2 gap-3">
        {[
          { label: "Strategy", value: plan.strategy, color: "border-blue-200 dark:border-blue-500/20 bg-blue-50 dark:bg-blue-500/5" },
          { label: "Entry Plan", value: plan.entry_plan, color: "border-green-200 dark:border-green-500/20 bg-green-50 dark:bg-green-500/5" },
          { label: "Exit Plan", value: plan.exit_plan, color: "border-yellow-200 dark:border-yellow-500/20 bg-yellow-50 dark:bg-yellow-500/5" },
          { label: "Risk Management", value: plan.risk_management, color: "border-red-200 dark:border-red-500/20 bg-red-50 dark:bg-red-500/5" },
        ].map(({ label, value, color }) => (
          <div key={label} className={`rounded-xl border p-3 ${color}`}>
            <p className="text-xs font-semibold text-muted-foreground mb-1">{label}</p>
            <p className="text-xs text-foreground/80 leading-relaxed">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-blue-100 dark:border-border/40 bg-white dark:bg-secondary/20 p-3 shadow-sm dark:shadow-none">
        <p className="text-xs font-semibold text-muted-foreground mb-1">Timeline</p>
        <p className="text-xs text-foreground/80">{plan.timeline}</p>
      </div>
    </div>
  )
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function PortfolioPage() {
  const { user } = useAuth()
  const [assets, setAssets] = useState<Asset[]>([])
  const [loadingAssets, setLoadingAssets] = useState(true)
  const [refreshingPrices, setRefreshingPrices] = useState(false)

  const [showDialog, setShowDialog] = useState(false)
  const [editAsset, setEditAsset] = useState<Asset | null>(null)
  const [form, setForm] = useState({ symbol: "BTC", quantity: "", buyPrice: "" })
  const [saving, setSaving] = useState(false)

  const [analysis, setAnalysis] = useState<PortfolioAnalysisResult | string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisFromCache, setAnalysisFromCache] = useState(false)
  const [predictions, setPredictions] = useState<Record<string, ForecastResult>>({})
  const [predicting, setPredicting] = useState<string | null>(null)
  const [showRawPredictions, setShowRawPredictions] = useState<Record<string, boolean>>({})
  const [showPlanner, setShowPlanner] = useState(false)
  const [planForm, setPlanForm] = useState({ budget: "", risk: "Moderate", duration: "6 months" })
  const [plan, setPlan] = useState<InvestmentPlanResult | string | null>(null)
  const [planFromCache, setPlanFromCache] = useState(false)
  const [planning, setPlanning] = useState(false)

  useEffect(() => {
    if (!user) return
    const q = query(collection(db, "users", user.uid, "portfolio"), orderBy("createdAt", "asc"))
    const unsub = onSnapshot(q, async (snapshot) => {
      const raw = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Asset))
      setAssets(raw)
      setLoadingAssets(false)
    })
    return unsub
  }, [user])

  const refreshPrices = useCallback(async () => {
    if (!user || assets.length === 0) return
    setRefreshingPrices(true)
    await Promise.all(
      assets.map(async (asset) => {
        const price = await fetchLivePrice(asset.symbol)
        if (price > 0) {
          const ref = doc(db, "users", user.uid, "portfolio", asset.id)
          await updateDoc(ref, { currentPrice: price })
        }
      })
    )
    sessionStorage.setItem("portfolioRefreshTime", Date.now().toString())
    setRefreshingPrices(false)
  }, [user, assets])

  useEffect(() => {
    if (!loadingAssets && assets.length > 0) {
      const lastRefresh = sessionStorage.getItem("portfolioRefreshTime")
      const now = Date.now()
      if (!lastRefresh || now - parseInt(lastRefresh) > 60000) {
        refreshPrices()
      }
      const interval = setInterval(refreshPrices, 30000)
      return () => clearInterval(interval)
    }
  }, [loadingAssets]) // eslint-disable-line

  const openAdd = () => { setEditAsset(null); setForm({ symbol: "BTC", quantity: "", buyPrice: "" }); setShowDialog(true) }
  const openEdit = (a: Asset) => { setEditAsset(a); setForm({ symbol: a.symbol, quantity: String(a.quantity), buyPrice: String(a.buyPrice) }); setShowDialog(true) }

  const handleSave = async () => {
    if (!user || !form.quantity || !form.buyPrice) return
    setSaving(true)
    const sym = form.symbol.toUpperCase()
    const name = SUPPORTED_COINS[sym] ?? sym
    const currentPrice = await fetchLivePrice(sym)
    if (editAsset) {
      const ref = doc(db, "users", user.uid, "portfolio", editAsset.id)
      await updateDoc(ref, { symbol: sym, name, quantity: parseFloat(form.quantity), buyPrice: parseFloat(form.buyPrice), currentPrice })
    } else {
      await addDoc(collection(db, "users", user.uid, "portfolio"), { symbol: sym, name, quantity: parseFloat(form.quantity), buyPrice: parseFloat(form.buyPrice), currentPrice, createdAt: serverTimestamp() })
    }
    setSaving(false); setShowDialog(false); setEditAsset(null)
  }

  const handleDelete = async (id: string) => { if (!user) return; await deleteDoc(doc(db, "users", user.uid, "portfolio", id)) }

  const handleAnalyze = async () => {
    setAnalyzing(true)
    setAnalysisFromCache(false)
    const data = assets.map((a) => ({
      symbol: a.symbol, quantity: a.quantity,
      avgBuy: a.buyPrice, currentPrice: a.currentPrice,
      pnlPct: (((a.currentPrice - a.buyPrice) / a.buyPrice) * 100).toFixed(2) + "%",
      allocation: ((a.quantity * a.currentPrice) / assets.reduce((s, x) => s + x.quantity * (x.currentPrice || x.buyPrice), 0) * 100).toFixed(1) + "%",
    }))
    const result = await analyzePortfolioWithFallbackAction(data, user?.uid)
    if (typeof result !== "string" && (result as PortfolioAnalysisResult & { fromCache?: boolean }).fromCache) {
      setAnalysisFromCache(true)
    }
    setAnalysis(result)
    setAnalyzing(false)
  }

  const handlePredict = async (asset: Asset) => {
    setPredicting(asset.symbol)
    const result = await getPredictionAction(asset.symbol, asset.currentPrice)
    setPredictions((prev) => ({ ...prev, [asset.symbol]: result }))
    setPredicting(null)
  }

  const handlePlan = async () => {
    if (!planForm.budget) return
    setPlanning(true)
    setPlanFromCache(false)
    const result = await getInvestmentPlanAction(parseFloat(planForm.budget), planForm.risk, planForm.duration, user?.uid)
    if (typeof result !== "string" && (result as InvestmentPlanResult & { fromCache?: boolean }).fromCache) {
      setPlanFromCache(true)
    }
    setPlan(result)
    setPlanning(false)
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
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
          <p className="text-sm text-muted-foreground">Loading your portfolio...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Invested", value: formatUSD(totalInvested), color: "text-foreground" },
          { label: "Portfolio Value", value: formatUSD(totalCurrent), color: "text-blue-400" },
          { label: "Total P&L", value: `${totalPnL >= 0 ? "+" : ""}${formatUSD(totalPnL)}`, color: totalPnL >= 0 ? "text-green-400" : "text-red-400" },
          { label: "Return", value: `${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%`, color: pnlPct >= 0 ? "text-green-400" : "text-red-400" },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-border/60 p-5 bg-card">
            <p className="text-xs text-muted-foreground font-medium mb-2">{s.label}</p>
            <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Donut Chart + Export */}
      {assets.length > 0 && (
        <div className="grid md:grid-cols-2 gap-4">
          <PortfolioDonutChart assets={assets} />
          <div className="rounded-2xl border border-border/60 p-5 flex flex-col justify-center bg-card">
            <h3 className="font-semibold text-sm mb-1">Export Portfolio</h3>
            <p className="text-xs text-muted-foreground mb-5">Download your portfolio data as a report.</p>
            <div className="flex flex-col gap-3">
              <button onClick={() => exportPortfolioCSV(assets)} className="flex items-center gap-2 px-4 py-3 rounded-xl border border-border hover:border-green-500/40 hover:bg-green-600/5 text-sm font-medium transition-all">
                <Download className="h-4 w-4 text-green-400" />
                <div className="text-left flex-1">
                  <p className="text-foreground">Export as CSV</p>
                  <p className="text-[10px] text-muted-foreground">Spreadsheet format</p>
                </div>
              </button>
              <button onClick={() => exportPortfolioPDF(assets)} className="flex items-center gap-2 px-4 py-3 rounded-xl border border-border hover:border-blue-500/40 hover:bg-blue-600/5 text-sm font-medium transition-all">
                <FileText className="h-4 w-4 text-blue-400" />
                <div className="text-left flex-1">
                  <p className="text-foreground">Export as PDF</p>
                  <p className="text-[10px] text-muted-foreground">Printable report with charts</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Best / Worst */}
      {assets.length >= 2 && (
        <div className="grid grid-cols-2 gap-4">
          {[
            { label: "🏆 Best Performer", asset: best, color: "text-green-400 border-green-500/20 bg-green-500/5" },
            { label: "⚠ Worst Performer", asset: worst, color: "text-red-400 border-red-500/20 bg-red-500/5" },
          ].map(({ label, asset, color }) => (
            <div key={label} className={`rounded-2xl border p-4 ${color}`}>
              <p className="text-xs font-medium mb-2 opacity-70">{label}</p>
              <p className="font-bold text-foreground">{asset.name}</p>
              <p className="text-sm mt-1">
                {(((asset.currentPrice || asset.buyPrice) - asset.buyPrice) / asset.buyPrice * 100).toFixed(2)}% return
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Holdings Table */}
      <div className="rounded-2xl border border-border/60 overflow-hidden bg-card">
        <div className="flex items-center justify-between p-5 border-b border-border/60">
          <h2 className="font-semibold flex items-center gap-2">
            <PieIcon className="h-4 w-4 text-blue-400" /> Holdings
            <span className="text-xs text-muted-foreground font-normal">({assets.length} assets)</span>
          </h2>
          <div className="flex gap-2">
            <button onClick={refreshPrices} disabled={refreshingPrices} className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingPrices ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button onClick={handleAnalyze} disabled={analyzing || assets.length === 0} className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border border-transparent dark:border-purple-500/30 bg-purple-600 text-white hover:bg-purple-700 dark:bg-purple-600/20 dark:text-purple-300 dark:hover:bg-purple-600/30 transition-colors disabled:opacity-50">
              {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Brain className="h-3.5 w-3.5" />}
              AI Analysis
            </button>
            <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors">
              <Plus className="h-3.5 w-3.5" /> Add Asset
            </button>
          </div>
        </div>

        {assets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
            <div className="p-4 rounded-2xl bg-secondary/50"><PackageOpen className="h-10 w-10 text-muted-foreground" /></div>
            <div>
              <p className="font-semibold">No assets yet</p>
              <p className="text-sm text-muted-foreground mt-1">Add your first crypto holding to get started</p>
            </div>
            <button onClick={openAdd} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors">
              <Plus className="h-4 w-4" /> Add Your First Asset
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-xs text-muted-foreground border-b border-border/40">
                  {["Asset", "Holdings", "Avg. Buy", "Current Price", "Value", "P&L", "P&L %", "Forecast", ""].map((h) => (
                    <th key={h} className="text-left px-5 py-3 font-medium whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {assets.map((asset) => {
                  const cur = asset.currentPrice || asset.buyPrice
                  const pnl = (cur - asset.buyPrice) * asset.quantity
                  const pnlP = ((cur - asset.buyPrice) / asset.buyPrice) * 100
                  const pred = predictions[asset.symbol]
                  return (
                    <tr key={asset.id} className="border-b border-border/30 hover:bg-white/2 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-blue-600/20 border border-blue-500/20 flex items-center justify-center text-xs font-bold text-blue-300">
                            {asset.symbol.charAt(0)}
                          </div>
                          <div>
                            <p className="font-semibold text-sm">{asset.symbol}</p>
                            <p className="text-xs text-muted-foreground">{asset.name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm">{asset.quantity}</td>
                      <td className="px-5 py-4 text-sm text-muted-foreground">{formatUSD(asset.buyPrice)}</td>
                      <td className="px-5 py-4 text-sm font-mono">
                        {cur > 0 ? formatUSD(cur) : <span className="text-muted-foreground text-xs">fetching…</span>}
                      </td>
                      <td className="px-5 py-4 text-sm font-medium">{formatUSD(asset.quantity * cur)}</td>
                      <td className={`px-5 py-4 text-sm font-medium ${pnl >= 0 ? "text-green-400" : "text-red-400"}`}>
                        {pnl >= 0 ? "+" : ""}{formatUSD(pnl)}
                      </td>
                      <td className={`px-5 py-4 ${pnlP >= 0 ? "text-green-400" : "text-red-400"}`}>
                        <span className="text-sm font-bold">{pnlP >= 0 ? "+" : ""}{pnlP.toFixed(2)}%</span>
                      </td>
                      <td className="px-5 py-4">
                        {pred ? (
                          <div className="space-y-1">
                            <TrendBadge type={pred.trend} />
                            <div className="mt-1"><ModelBadge status={pred.status} /></div>
                          </div>
                        ) : (
                          <button onClick={() => handlePredict(asset)} disabled={predicting === asset.symbol} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 disabled:opacity-50">
                            {predicting === asset.symbol ? <Loader2 className="h-3 w-3 animate-spin" /> : <Zap className="h-3 w-3" />}
                            Predict
                          </button>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex gap-1">
                          <button onClick={() => openEdit(asset)} className="p-1.5 rounded-lg hover:bg-blue-500/10 text-muted-foreground hover:text-blue-400 transition-colors"><Edit3 className="h-3.5 w-3.5" /></button>
                          <button onClick={() => handleDelete(asset.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors"><Trash2 className="h-3.5 w-3.5" /></button>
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

      {/* AI Analysis Panel */}
      {analysis && (
        typeof analysis === "string" ? (
          <div className="rounded-2xl border border-red-500/20 p-4 bg-red-500/5">
            <p className="text-sm text-red-400">{analysis}</p>
          </div>
        ) : (
          <div>
            {analysisFromCache && (
              <div className="mb-2 flex items-center gap-1.5 text-xs text-blue-400 px-1">
                <span>📦</span> Cached result from today — no new AI call needed
              </div>
            )}
            <PortfolioAnalysisPanel data={analysis} />
          </div>
        )
      )}

      {/* Predictions Panel */}
      {Object.keys(predictions).length > 0 && (
        <div className="rounded-2xl border border-border/60 p-6 bg-card">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Zap className="h-4 w-4 text-blue-400" /> TFT-PELT Predictions
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.values(predictions).map((pred) => {
              const isRawOpen = showRawPredictions[pred.symbol] || false
              const raw = pred.rawPredictions || []
              return (
                <div key={pred.symbol} className="rounded-xl border border-border/50 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-bold">{pred.symbol}</span>
                    <TrendBadge type={pred.trend} />
                  </div>
                  <div className="mb-2 flex items-center gap-2 flex-wrap">
                    <ModelBadge status={pred.status} />
                    {pred.fromCache && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400">📦 Cached today</span>
                    )}
                  </div>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Confidence</span>
                      <span className="font-medium">{pred.confidence}%</span>
                    </div>
                    <div className="w-full bg-secondary rounded-full h-1.5">
                      <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${pred.confidence}%` }} />
                    </div>
                    <div className="flex justify-between pt-1">
                      <span className="text-muted-foreground">Target</span>
                      <span className="font-medium text-blue-400">${parseFloat(pred.targetPrice).toLocaleString()}</span>
                    </div>
                  </div>
                  {pred.validationReason && (
                    <p className="mt-2 text-[10px] text-muted-foreground border-t border-border/30 pt-2 leading-relaxed">
                      {pred.validationReason}
                    </p>
                  )}

                  {/* Raw TFT Prediction Values Toggle */}
                  {raw.length > 0 && (
                    <div className="mt-3 border-t border-border/30 pt-3">
                      <button
                        onClick={() => setShowRawPredictions(prev => ({ ...prev, [pred.symbol]: !isRawOpen }))}
                        className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-blue-400 transition-colors w-full"
                      >
                        <BarChart2 className="h-3 w-3" />
                        Show Raw Model Predictions
                        {isRawOpen ? <ChevronUp className="h-3 w-3 ml-auto" /> : <ChevronDown className="h-3 w-3 ml-auto" />}
                      </button>
                      {isRawOpen && (
                        <div className="mt-2 space-y-1">
                          <p className="text-[10px] text-muted-foreground font-semibold mb-1.5">Step-by-step TFT price predictions (hourly):</p>
                          <div className="max-h-[180px] overflow-y-auto space-y-1">
                            {raw.map((val, i) => (
                              <div key={i} className="flex justify-between text-[11px] px-2 py-0.5 rounded bg-secondary/30">
                                <span className="text-muted-foreground">T+{i + 1}h</span>
                                <span className="font-mono font-medium text-blue-300">${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            ))}
                          </div>
                          {pred.quantiles && (
                            <div className="mt-2 p-2 rounded-lg bg-secondary/20 text-[10px] space-y-1">
                              <p className="font-semibold text-muted-foreground">Quantile Bounds (last step):</p>
                              <div className="flex justify-between">
                                <span className="text-green-400">Low (10th %ile)</span>
                                <span className="font-mono">${(pred.quantiles.low.at(-1) ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-red-400">High (90th %ile)</span>
                                <span className="font-mono">${(pred.quantiles.high.at(-1) ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Investment Planner */}
      <div className="rounded-2xl border border-border/60 overflow-hidden bg-card">
        <div className="flex items-center justify-between p-5 border-b border-border/60">
          <h3 className="font-semibold flex items-center gap-2">
            <Target className="h-4 w-4 text-blue-400" /> AI Investment Planner
            <span className="text-xs text-muted-foreground font-normal border border-border px-2 py-0.5 rounded-full">Gemini</span>
          </h3>
          <button onClick={() => setShowPlanner(!showPlanner)} className="text-xs text-blue-400 hover:text-blue-300">
            {showPlanner ? "Collapse ▲" : "Expand ▼"}
          </button>
        </div>
        {showPlanner && (
          <div className="p-5 space-y-4">
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Budget (USD)</label>
                <input type="number" value={planForm.budget} onChange={(e) => setPlanForm((p) => ({ ...p, budget: e.target.value }))} placeholder="5000" className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Risk Level</label>
                <select value={planForm.risk} onChange={(e) => setPlanForm((p) => ({ ...p, risk: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">
                  {["Low", "Moderate", "High", "Aggressive"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Duration</label>
                <select value={planForm.duration} onChange={(e) => setPlanForm((p) => ({ ...p, duration: e.target.value }))} className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">
                  {["1 month", "3 months", "6 months", "1 year", "2+ years"].map((d) => <option key={d}>{d}</option>)}
                </select>
              </div>
            </div>
            <button onClick={handlePlan} disabled={planning || !planForm.budget} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50">
              {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
              Generate Investment Plan
            </button>
            {plan && (
              typeof plan === "string" ? (
                <div className="rounded-xl border border-blue-500/20 bg-blue-600/5 p-4">
                  <p className="text-sm whitespace-pre-wrap leading-relaxed text-muted-foreground">{plan}</p>
                </div>
              ) : (
                <div>
                  {planFromCache && (
                    <div className="mb-2 flex items-center gap-1.5 text-xs text-blue-400">
                      <span>📦</span> Cached result from today
                    </div>
                  )}
                  <InvestmentPlanPanel plan={plan} />
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Dialog */}
      {showDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="rounded-2xl border border-border/60 p-6 w-full max-w-sm mx-4 bg-card">
            <h3 className="font-semibold mb-5">{editAsset ? "Edit Asset" : "Add Asset"}</h3>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Coin Symbol</label>
                <select value={form.symbol} onChange={(e) => setForm((p) => ({ ...p, symbol: e.target.value }))} disabled={!!editAsset} className="w-full px-3 py-2.5 rounded-xl bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50">
                  {Object.entries(SUPPORTED_COINS).map(([sym, name]) => (<option key={sym} value={sym}>{sym} — {name}</option>))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Quantity</label>
                <input type="number" step="any" min="0" value={form.quantity} onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))} placeholder="e.g. 0.5" className="w-full px-3 py-2.5 rounded-xl bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Buy Price (USD)</label>
                <input type="number" step="any" min="0" value={form.buyPrice} onChange={(e) => setForm((p) => ({ ...p, buyPrice: e.target.value }))} placeholder="e.g. 40000" className="w-full px-3 py-2.5 rounded-xl bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <p className="text-xs text-muted-foreground">💡 Current market price will be fetched from Binance automatically.</p>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => { setShowDialog(false); setEditAsset(null) }} disabled={saving} className="flex-1 py-2.5 rounded-xl border border-border text-sm hover:bg-secondary/80 transition-colors disabled:opacity-50">Cancel</button>
              <button onClick={handleSave} disabled={saving || !form.quantity || !form.buyPrice} className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {saving ? "Saving…" : editAsset ? "Update" : "Add Asset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
