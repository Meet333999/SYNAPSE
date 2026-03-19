"use client"

import { useState } from "react"
import { 
  Plus, Trash2, Edit3, TrendingUp, TrendingDown, Minus,
  Brain, Zap, Target, AlertTriangle, Loader2, PieChart
} from "lucide-react"
import { analyzePortfolioAction, getPredictionAction, getInvestmentPlanAction } from "@/app/actions"

interface Asset {
  id: string
  symbol: string
  name: string
  quantity: number
  buyPrice: number
  currentPrice: number
}

const COIN_PRICES: Record<string, { name: string; price: number }> = {
  BTC: { name: "Bitcoin", price: 68420 },
  ETH: { name: "Ethereum", price: 3541 },
  SOL: { name: "Solana", price: 147 },
  BNB: { name: "BNB", price: 573 },
  ADA: { name: "Cardano", price: 0.47 },
  XRP: { name: "XRP", price: 0.63 },
  DOT: { name: "Polkadot", price: 8.2 },
  AVAX: { name: "Avalanche", price: 38.5 },
}

const INITIAL_ASSETS: Asset[] = [
  { id: "1", symbol: "BTC", name: "Bitcoin", quantity: 0.5, buyPrice: 52000, currentPrice: 68420 },
  { id: "2", symbol: "ETH", name: "Ethereum", quantity: 3.2, buyPrice: 2800, currentPrice: 3541 },
  { id: "3", symbol: "SOL", name: "Solana", quantity: 50, buyPrice: 95, currentPrice: 147 },
]

function formatUSD(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function Badge({ type }: { type: "BULLISH" | "BEARISH" | "NEUTRAL" }) {
  const map = { BULLISH: "bg-green-500/15 text-green-400 border-green-500/30", BEARISH: "bg-red-500/15 text-red-400 border-red-500/30", NEUTRAL: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30" }
  return <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${map[type]}`}>{type}</span>
}

export default function PortfolioPage() {
  const [assets, setAssets] = useState<Asset[]>(INITIAL_ASSETS)
  const [showDialog, setShowDialog] = useState(false)
  const [editAsset, setEditAsset] = useState<Asset | null>(null)
  const [form, setForm] = useState({ symbol: "BTC", quantity: "", buyPrice: "" })
  const [analysis, setAnalysis] = useState("")
  const [analyzing, setAnalyzing] = useState(false)
  const [predictions, setPredictions] = useState<Record<string, any>>({})
  const [predicting, setPredicting] = useState<string | null>(null)
  const [showPlanner, setShowPlanner] = useState(false)
  const [planForm, setPlanForm] = useState({ budget: "", risk: "Moderate", duration: "6 months" })
  const [plan, setPlan] = useState("")
  const [planning, setPlanning] = useState(false)

  const totalInvested = assets.reduce((s, a) => s + a.quantity * a.buyPrice, 0)
  const totalCurrent = assets.reduce((s, a) => s + a.quantity * a.currentPrice, 0)
  const totalPnL = totalCurrent - totalInvested
  const pnlPct = totalInvested > 0 ? (totalPnL / totalInvested) * 100 : 0
  const sortedByPnl = [...assets].sort((a, b) => {
    const pnlA = (a.currentPrice - a.buyPrice) / a.buyPrice
    const pnlB = (b.currentPrice - b.buyPrice) / b.buyPrice
    return pnlB - pnlA
  })
  const best = sortedByPnl[0]
  const worst = sortedByPnl[sortedByPnl.length - 1]

  const handleSave = () => {
    const coinInfo = COIN_PRICES[form.symbol.toUpperCase()]
    if (!coinInfo || !form.quantity || !form.buyPrice) return
    if (editAsset) {
      setAssets(prev => prev.map(a => a.id === editAsset.id ? { ...a, symbol: form.symbol.toUpperCase(), name: coinInfo.name, quantity: parseFloat(form.quantity), buyPrice: parseFloat(form.buyPrice), currentPrice: coinInfo.price } : a))
    } else {
      setAssets(prev => [...prev, { id: Date.now().toString(), symbol: form.symbol.toUpperCase(), name: coinInfo.name, quantity: parseFloat(form.quantity), buyPrice: parseFloat(form.buyPrice), currentPrice: coinInfo.price }])
    }
    setShowDialog(false)
    setEditAsset(null)
    setForm({ symbol: "BTC", quantity: "", buyPrice: "" })
  }

  const handleEdit = (a: Asset) => { setEditAsset(a); setForm({ symbol: a.symbol, quantity: String(a.quantity), buyPrice: String(a.buyPrice) }); setShowDialog(true) }
  const handleDelete = (id: string) => setAssets(prev => prev.filter(a => a.id !== id))

  const handleAnalyze = async () => {
    setAnalyzing(true)
    const data = assets.map(a => ({ symbol: a.symbol, quantity: a.quantity, buyPrice: a.buyPrice, currentPrice: a.currentPrice, pnlPct: ((a.currentPrice - a.buyPrice) / a.buyPrice * 100).toFixed(2) + "%" }))
    const result = await analyzePortfolioAction(data)
    setAnalysis(result)
    setAnalyzing(false)
  }

  const handlePredict = async (asset: Asset) => {
    setPredicting(asset.symbol)
    const result = await getPredictionAction(asset.symbol, asset.currentPrice)
    setPredictions(prev => ({ ...prev, [asset.symbol]: result }))
    setPredicting(null)
  }

  const handlePlan = async () => {
    if (!planForm.budget) return
    setPlanning(true)
    const result = await getInvestmentPlanAction(parseFloat(planForm.budget), planForm.risk, planForm.duration)
    setPlan(result)
    setPlanning(false)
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
        ].map(s => (
          <div key={s.label} className="rounded-2xl border border-border/60 p-5" style={{background: "hsl(222, 47%, 13%)"}}>
            <p className="text-xs text-muted-foreground font-medium mb-2">{s.label}</p>
            <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Best / Worst */}
      {assets.length >= 2 && (
        <div className="grid grid-cols-2 gap-4">
          {[{ label: "🏆 Best Performer", asset: best, icon: TrendingUp, color: "text-green-400 border-green-500/20 bg-green-500/5" },
            { label: "⚠ Worst Performer", asset: worst, icon: TrendingDown, color: "text-red-400 border-red-500/20 bg-red-500/5" }
          ].map(({ label, asset, color }) => (
            <div key={label} className={`rounded-2xl border p-4 ${color}`}>
              <p className="text-xs font-medium mb-2 opacity-70">{label}</p>
              <p className="font-bold text-foreground">{asset.name}</p>
              <p className="text-sm mt-1">
                {((asset.currentPrice - asset.buyPrice) / asset.buyPrice * 100).toFixed(2)}% return
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Holdings Table */}
      <div className="rounded-2xl border border-border/60 overflow-hidden" style={{background: "hsl(222, 47%, 13%)"}}>
        <div className="flex items-center justify-between p-5 border-b border-border/60">
          <h2 className="font-semibold flex items-center gap-2">
            <PieChart className="h-4 w-4 text-blue-400" /> Holdings
            <span className="text-xs text-muted-foreground font-normal">({assets.length} assets)</span>
          </h2>
          <div className="flex gap-2">
            <button onClick={handleAnalyze} disabled={analyzing} className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-purple-600/20 border border-purple-500/30 text-purple-300 hover:bg-purple-600/30 transition-colors disabled:opacity-50">
              {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Brain className="h-3.5 w-3.5" />}
              AI Analysis
            </button>
            <button onClick={() => setShowDialog(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors">
              <Plus className="h-3.5 w-3.5" /> Add Asset
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-xs text-muted-foreground border-b border-border/40">
                {["Asset", "Holdings", "Avg. Buy", "Current", "Value", "P&L", "P&L %", "Forecast", ""].map(h => (
                  <th key={h} className="text-left px-5 py-3 font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => {
                const pnl = (asset.currentPrice - asset.buyPrice) * asset.quantity
                const pnlP = ((asset.currentPrice - asset.buyPrice) / asset.buyPrice) * 100
                const pred = predictions[asset.symbol]
                return (
                  <tr key={asset.id} className="border-b border-border/30 hover:bg-white/2 transition-colors">
                    <td className="px-5 py-4">
                      <p className="font-semibold">{asset.symbol}</p>
                      <p className="text-xs text-muted-foreground">{asset.name}</p>
                    </td>
                    <td className="px-5 py-4 text-sm">{asset.quantity}</td>
                    <td className="px-5 py-4 text-sm text-muted-foreground">{formatUSD(asset.buyPrice)}</td>
                    <td className="px-5 py-4 text-sm">{formatUSD(asset.currentPrice)}</td>
                    <td className="px-5 py-4 text-sm font-medium">{formatUSD(asset.quantity * asset.currentPrice)}</td>
                    <td className={`px-5 py-4 text-sm font-medium ${pnl >= 0 ? "text-green-400" : "text-red-400"}`}>
                      {pnl >= 0 ? "+" : ""}{formatUSD(pnl)}
                    </td>
                    <td className={`px-5 py-4 ${pnlP >= 0 ? "text-green-400" : "text-red-400"}`}>
                      <span className="text-sm font-bold">{pnlP >= 0 ? "+" : ""}{pnlP.toFixed(2)}%</span>
                    </td>
                    <td className="px-5 py-4">
                      {pred ? (
                        <Badge type={pred.trend} />
                      ) : (
                        <button
                          onClick={() => handlePredict(asset)}
                          disabled={predicting === asset.symbol}
                          className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 disabled:opacity-50"
                        >
                          {predicting === asset.symbol ? <Loader2 className="h-3 w-3 animate-spin" /> : <Zap className="h-3 w-3" />}
                          Predict
                        </button>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex gap-1">
                        <button onClick={() => handleEdit(asset)} className="p-1.5 rounded-lg hover:bg-blue-500/10 text-muted-foreground hover:text-blue-400 transition-colors">
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => handleDelete(asset.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors">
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
      </div>

      {/* AI Analysis */}
      {analysis && (
        <div className="rounded-2xl border border-purple-500/30 p-6" style={{background: "rgba(147,51,234,0.08)"}}>
          <div className="flex items-center gap-2 mb-4">
            <Brain className="h-5 w-5 text-purple-400" />
            <h3 className="font-semibold text-purple-300">AI Portfolio Analysis</h3>
          </div>
          <div className="prose prose-sm prose-invert max-w-none">
            <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{analysis}</p>
          </div>
        </div>
      )}

      {/* Predictions Panel */}
      {Object.keys(predictions).length > 0 && (
        <div className="rounded-2xl border border-border/60 p-6" style={{background: "hsl(222, 47%, 13%)"}}>
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Zap className="h-4 w-4 text-blue-400" /> TFT-PELT Predictions
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.values(predictions).map((pred: any) => (
              <div key={pred.symbol} className="rounded-xl border border-border/50 p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-bold">{pred.symbol}</span>
                  <Badge type={pred.trend} />
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Confidence</span>
                    <span className="font-medium">{pred.confidence}%</span>
                  </div>
                  <div className="w-full bg-secondary rounded-full h-1.5">
                    <div className="h-1.5 rounded-full bg-blue-500" style={{width: `${pred.confidence}%`}} />
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-muted-foreground">Target</span>
                    <span className="font-medium text-blue-400">${parseFloat(pred.targetPrice).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Horizon</span>
                    <span className="text-xs">{pred.horizon.split("(")[1]?.replace(")", "") || pred.horizon}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Investment Planner */}
      <div className="rounded-2xl border border-border/60 overflow-hidden" style={{background: "hsl(222, 47%, 13%)"}}>
        <div className="flex items-center justify-between p-5 border-b border-border/60">
          <h3 className="font-semibold flex items-center gap-2">
            <Target className="h-4 w-4 text-blue-400" /> AI Investment Planner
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
                <input type="number" value={planForm.budget} onChange={e => setPlanForm(p => ({...p, budget: e.target.value}))} placeholder="5000" className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Risk Level</label>
                <select value={planForm.risk} onChange={e => setPlanForm(p => ({...p, risk: e.target.value}))} className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">
                  {["Low", "Moderate", "High", "Aggressive"].map(r => <option key={r}>{r}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Duration</label>
                <select value={planForm.duration} onChange={e => setPlanForm(p => ({...p, duration: e.target.value}))} className="w-full px-3 py-2 rounded-lg bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">
                  {["1 month", "3 months", "6 months", "1 year", "2+ years"].map(d => <option key={d}>{d}</option>)}
                </select>
              </div>
            </div>
            <button onClick={handlePlan} disabled={planning || !planForm.budget} className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50">
              {planning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
              Generate Investment Plan
            </button>
            {plan && (
              <div className="rounded-xl border border-blue-500/20 bg-blue-600/5 p-4">
                <p className="text-sm whitespace-pre-wrap leading-relaxed text-muted-foreground">{plan}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add/Edit Dialog */}
      {showDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="rounded-2xl border border-border/60 p-6 w-full max-w-sm mx-4" style={{background: "hsl(222, 47%, 13%)"}}>
            <h3 className="font-semibold mb-5">{editAsset ? "Edit Asset" : "Add Asset"}</h3>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Coin Symbol</label>
                <select value={form.symbol} onChange={e => setForm(p => ({...p, symbol: e.target.value}))} className="w-full px-3 py-2.5 rounded-xl bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">
                  {Object.keys(COIN_PRICES).map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Quantity</label>
                <input type="number" value={form.quantity} onChange={e => setForm(p => ({...p, quantity: e.target.value}))} placeholder="0.5" className="w-full px-3 py-2.5 rounded-xl bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Buy Price (USD)</label>
                <input type="number" value={form.buyPrice} onChange={e => setForm(p => ({...p, buyPrice: e.target.value}))} placeholder="40000" className="w-full px-3 py-2.5 rounded-xl bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => { setShowDialog(false); setEditAsset(null) }} className="flex-1 py-2.5 rounded-xl border border-border text-sm hover:bg-secondary/80 transition-colors">Cancel</button>
              <button onClick={handleSave} className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors">
                {editAsset ? "Update" : "Add"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
