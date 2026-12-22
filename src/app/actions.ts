"use server"

import {
  callGeminiJSON,
  callGeminiText,
  formatGeminiError,
  getGeminiConfig,
} from "@/services/gemini"
import {
  buildCacheKey,
  getCached,
  pruneOldCache,
  setCached,
} from "@/services/ai-cache"
import {
  getAudiencePromptDirective,
  normalizeExperienceLevel,
  type UserExperienceLevel,
} from "@/lib/experience"

const BACKEND_API_URL = (
  process.env.BACKEND_API_URL ||
  process.env.TFT_API_URL ||
  (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:8000")
).replace(/\/+$/, "")

const BACKEND_API_SECRET = (process.env.BACKEND_API_SECRET || "").trim()

try {
  pruneOldCache()
} catch {
  // Ignore non-critical startup cache pruning errors
}

// ── Shared Types ──────────────────────────────────────────────────────────────

export type ModelChoice = "chronos-2" | "chronos-3"

export interface PeltRegimeInfo {
  regime: "bull" | "bear" | "neutral"
  changepoints: number[]
  changepoint_timestamps: string[]
  last_changepoint_at: string | null
  regime_duration_hours: number
  segment_return_pct: number
  volatility_24h_pct: number
  summary: string
}

export interface ForecastStep {
  step: number
  timestamp: string
  median: number
  low: number
  high: number
  uncertaintyPct: number
}

export interface ForecastEvaluation {
  symbol: string
  modelKey: ModelChoice
  windowsEvaluated: number
  contextHours: number
  horizonHours: number
  totalPointsEvaluated: number
  mae: number
  rmse: number
  mapePct: number
  quantileLoss: number
  weightedQuantileLoss: number
  directionalAccuracyPct: number
  intervalCoveragePct: number
  avgLatencyMs: number
  windows: Array<{
    originTimestamp: string
    endTimestamp: string
    anchorPrice: number
    actualEndPrice: number
    predictedEndPrice: number
    windowMae: number
    directionHit: boolean
  }>
  cached?: boolean
}

export interface HistoryCandle {
  timestamp: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface ChronosForecastResponse {
  symbol: string
  ticker: string
  currentPrice: number
  targetPrice: number
  expectedChangePct: number
  modelKey: ModelChoice
  modelMetadata: {
    key: ModelChoice
    modelId: string
    displayName: string
    generation: string
    parameters: string
    architecture: string
    attribution: string
    contextHours: number
    horizonHours: number
    quantileLevels: number[]
  }
  horizonHours: number
  contextHours: number
  forecast: ForecastStep[]
  prediction: number[]
  quantiles: {
    low: number[]
    median: number[]
    high: number[]
  }
  timestamps: string[]
  direction: "BULLISH" | "BEARISH" | "NEUTRAL"
  trend: "bullish" | "bearish" | "neutral"
  confidence: number
  uncertaintyAvgPct: number
  regime: PeltRegimeInfo
  metrics: {
    latencyMs: number
    loadTimeMs: number
    memoryRssMb: number
    gpuMemoryMb: number
    device: string
    cached: boolean
  }
  stale: boolean
  staleReason?: string
  generatedAt: string
  history?: HistoryCandle[]
  evaluation?: ForecastEvaluation
  geminiInterpretation?: string | null
  geminiAvailable?: boolean
  geminiError?: string | null
}

export interface ChronosComparisonResponse {
  symbol: string
  ticker: string
  currentPrice: number
  regime: PeltRegimeInfo
  history: HistoryCandle[]
  chronos2: ChronosForecastResponse
  chronos3: ChronosForecastResponse
  comparison: {
    agreement: boolean
    meanAbsoluteDifference: number
    meanPctDifference: number
    endTargetDelta: number
    endTargetDeltaPct: number
    latencyDeltaMs: number
  }
  generatedAt: string
  geminiComparison?: string | null
  geminiAvailable?: boolean
  geminiError?: string | null
}

export type PortfolioAnalysisResult = {
  key_insights: string[]
  analysis: string
  suggestions: string[]
  confidence: string
  fromCache?: boolean
}

export type CoinAnalysisResult = {
  trend: string
  momentum: string
  risk: string
  short_term_outlook: string
  long_term_outlook: string
  confidence: string
}

export type ChatResponseResult = {
  text: string
  source: "gemini"
  error?: string
}

export type InvestmentPlanResult = {
  allocation: Array<{
    coin: string
    percentage: number
    reasoning?: string
    target_price?: string
    usd_amount?: number
  }>
  strategy: string
  entry_plan: string
  exit_plan: string
  risk_management: string
  timeline: string
  confidence: string
  fromCache?: boolean
}

export type CoinComparisonResult = {
  summary: string
  best_coin: string
  worst_coin: string
  volatility_comparison: string
  liquidity_analysis: string
  recommendation: string
}

export type ForecastResult = {
  symbol: string
  trend: string
  confidence: number
  horizon: string
  targetPrice: string
  currentPrice?: number
  expectedChangePct?: number
  model: string
  modelKey?: ModelChoice
  modelAttribution?: string
  quantiles?: { low: number[]; high: number[]; median?: number[] }
  rawPredictions?: number[]
  timestamps?: string[]
  regime?: PeltRegimeInfo
  timestamp?: string
  modelAvailable: boolean
  stale?: boolean
  validationReason?: string
  status?: "valid" | "fallback"
  reasoning?: string
  geminiAvailable?: boolean
  geminiError?: string | null
  fromCache?: boolean
}

export async function getAIStatusAction() {
  return getGeminiConfig()
}

// ────────────────────────────────────────────────────────────────────────────
// 1. Chatbot (Centralized Gemini)
// ────────────────────────────────────────────────────────────────────────────

export async function getChatResponseAction(
  message: string,
  history: { role: string; content: string }[] = [],
  experienceLevel?: UserExperienceLevel
): Promise<ChatResponseResult> {
  const audienceDirective = getAudiencePromptDirective(experienceLevel, false)
  const historyText = history
    .slice(-8)
    .map((h) => `${h.role === "user" ? "User" : "SYNAPSE AI"}: ${h.content}`)
    .join("\n")

  const prompt = `You are SYNAPSE AI, a Senior Crypto Market Analyst and Quantitative Investment Strategist.
You provide grounded, risk-aware market intelligence in clean markdown.

${audienceDirective}

User question: ${message}
${historyText ? `\nRecent conversation context:\n${historyText}` : ""}

Guidelines:
- Respond directly in clean markdown (headings, bullet points, bold key figures). Do NOT output JSON.
- Match the depth, terminology, and clarity strictly to the AUDIENCE RESPONSE CATEGORY above.
- Do not fabricate live prices, percentages, or fake news events you were not given.
- Emphasize risk management, market structure, liquidity, and uncertainty.
- Include a brief reminder when appropriate that analysis is informational, not financial advice.`

  try {
    const text = await callGeminiText(prompt, { useCache: false, temperature: 0.3 })
    return { text, source: "gemini" }
  } catch (err) {
    const msg = formatGeminiError(err)
    return { text: `⚠ ${msg}`, source: "gemini", error: msg }
  }
}

export async function askContextualFollowUpAction(params: {
  title: string
  contextSummary: string
  question: string
  history?: Array<{ role: "user" | "ai"; content: string }>
  experienceLevel?: UserExperienceLevel
}): Promise<{ text: string; error?: string }> {
  const question = params.question.trim()
  if (!question) {
    return { text: "", error: "Please enter a question." }
  }

  const audienceDirective = getAudiencePromptDirective(params.experienceLevel)
  const priorTurns = (params.history || [])
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "SYNAPSE AI"}: ${m.content}`)
    .join("\n")

  const prompt = `You are SYNAPSE AI answering a focused follow-up question right inside a specific analysis section.

${audienceDirective}

SECTION TITLE: ${params.title}
ORIGINAL SECTION OUTPUT CONTEXT:
${params.contextSummary}
${priorTurns ? `\nPREVIOUS SECTION FOLLOW-UP Q&A:\n${priorTurns}` : ""}

USER FOLLOW-UP QUESTION: ${question}

STRICT RULES:
- Answer ONLY the user's question directly in 2-3 concise sentences (max 65 words).
- Stay strictly grounded in the ORIGINAL SECTION OUTPUT CONTEXT.
- Do NOT greet, repeat the entire card, or invent/alter numbers.`

  try {
    const text = await callGeminiText(prompt, { useCache: false, temperature: 0.25 })
    return { text }
  } catch (err) {
    const msg = formatGeminiError(err)
    return { text: msg, error: msg }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 2. Portfolio Analysis (Centralized Gemini)
// ────────────────────────────────────────────────────────────────────────────

export async function analyzePortfolioWithFallbackAction(
  portfolioData: unknown,
  userId?: string,
  experienceLevel?: UserExperienceLevel
): Promise<PortfolioAnalysisResult | string> {
  const level = normalizeExperienceLevel(experienceLevel)
  const cacheKey = buildCacheKey(
    "portfolio_analysis_v3",
    userId || "anon",
    level,
    JSON.stringify(portfolioData).slice(0, 300)
  )
  const cached = getCached<PortfolioAnalysisResult>(cacheKey)
  if (cached) {
    return { ...cached, fromCache: true }
  }

  const audienceDirective = getAudiencePromptDirective(level, true)
  const prompt = `Analyze this crypto portfolio concisely for concentration risk, P&L structure, and rebalancing.

${audienceDirective}

Portfolio Content: ${JSON.stringify(portfolioData)}

Return ONLY valid JSON matching this schema (no markdown fences):
{
  "key_insights": [
    "Crisp 1-line insight (max 14 words)",
    "Crisp 1-line insight (max 14 words)",
    "Crisp 1-line insight (max 14 words)"
  ],
  "analysis": "2 concise sentences (max 45 words total) evaluating diversification and drawdown risk.",
  "suggestions": [
    "Actionable 1-line suggestion (max 14 words)",
    "Actionable 1-line suggestion (max 14 words)"
  ],
  "confidence": "N/A"
}`

  try {
    const parsed = await callGeminiJSON<PortfolioAnalysisResult>(
      prompt,
      (v) =>
        Array.isArray(v.key_insights) &&
        typeof v.analysis === "string" &&
        Array.isArray(v.suggestions)
    )
    setCached(cacheKey, parsed)
    return parsed
  } catch (err) {
    return `⚠ ${formatGeminiError(err)}`
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 3. Watchlist Analysis (Centralized Gemini)
// ────────────────────────────────────────────────────────────────────────────

export async function analyzePortfolioAction(
  portfolioData: unknown,
  experienceLevel?: UserExperienceLevel
): Promise<string> {
  const audienceDirective = getAudiencePromptDirective(experienceLevel, true)
  const prompt = `Summarize this watchlist using ONLY the provided live metrics. Keep the entire reply under 75 words.

${audienceDirective}

Assets Data: ${JSON.stringify(portfolioData, null, 2)}

Format as 3 short markdown bullet points:
- **Momentum:** Standout strength vs weakness
- **Volatility:** Spread/range risk from the numbers
- **Takeaway:** 1 concise positioning note (not financial advice)`

  try {
    return await callGeminiText(prompt, { temperature: 0.25 })
  } catch (err) {
    return `⚠ ${formatGeminiError(err)}`
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 4. Coin Analysis (Centralized Gemini)
// ────────────────────────────────────────────────────────────────────────────

export async function analyzeCoinAction(params: {
  symbol: string
  name: string
  price: number
  change: number
  high: number
  low: number
  volume: number
  experienceLevel?: UserExperienceLevel
}): Promise<CoinAnalysisResult | string> {
  const audienceDirective = getAudiencePromptDirective(params.experienceLevel, true)
  const prompt = `Analyze ${params.name} (${params.symbol}) concisely from the live Binance snapshot.

${audienceDirective}

Return ONLY valid JSON matching this schema (no markdown fences):
{
  "trend": "Bullish | Bearish | Neutral",
  "momentum": "Strong | Moderate | Weak",
  "risk": "Low | Medium | High",
  "short_term_outlook": "1 crisp sentence (max 22 words) grounded in 24h change & range.",
  "long_term_outlook": "1 crisp sentence (max 22 words) on structural positioning & key risk.",
  "confidence": "N/A"
}

Live snapshot:
- Price: $${params.price}
- 24h Change: ${params.change.toFixed(2)}%
- 24h High: $${params.high}
- 24h Low: $${params.low}
- 24h Quote Volume: $${params.volume.toFixed(0)}`

  try {
    return await callGeminiJSON<CoinAnalysisResult>(
      prompt,
      (v) => Boolean(v.trend && v.short_term_outlook && v.long_term_outlook)
    )
  } catch (err) {
    return `⚠ ${formatGeminiError(err)}`
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 5. Coin Comparison (Centralized Gemini)
// ────────────────────────────────────────────────────────────────────────────

export async function compareCoinAnalysisAction(
  coins: Array<{
    symbol: string
    price: number
    change: number
    high: number
    low: number
    volume: number
  }>,
  experienceLevel?: UserExperienceLevel
): Promise<CoinComparisonResult | string> {
  const audienceDirective = getAudiencePromptDirective(experienceLevel, true)
  const prompt = `Compare these coins concisely using ONLY the live metrics below.

${audienceDirective}

Return ONLY valid JSON (no markdown fences):
{
  "summary": "1-2 short sentences (max 30 words) comparing momentum.",
  "best_coin": "SYMBOL — 1 short phrase (max 14 words)",
  "worst_coin": "SYMBOL — 1 short phrase (max 14 words)",
  "volatility_comparison": "1 short sentence (max 16 words) on intraday spread.",
  "liquidity_analysis": "1 short sentence (max 16 words) on volume depth.",
  "recommendation": "1 short risk takeaway (max 16 words)."
}

Coins: ${JSON.stringify(coins)}`

  try {
    return await callGeminiJSON<CoinComparisonResult>(
      prompt,
      (v) => Boolean(v.summary && v.best_coin && v.worst_coin)
    )
  } catch (err) {
    return `⚠ ${formatGeminiError(err)}`
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 6. Investment Planner (Centralized Gemini)
// ────────────────────────────────────────────────────────────────────────────

export async function getInvestmentPlanAction(
  budget: number,
  risk: string,
  duration: string,
  userId?: string,
  experienceLevel?: UserExperienceLevel
): Promise<InvestmentPlanResult | string> {
  const level = normalizeExperienceLevel(experienceLevel)
  const cacheKey = buildCacheKey(
    "investment_plan_v3",
    userId || "anon",
    level,
    String(budget),
    risk,
    duration
  )
  const cachedPlan = getCached<InvestmentPlanResult>(cacheKey)
  if (cachedPlan) {
    return { ...cachedPlan, fromCache: true }
  }

  const audienceDirective = getAudiencePromptDirective(level, true)
  const prompt = `Create a concise crypto allocation plan:
- Budget: $${budget}, Risk: ${risk}, Horizon: ${duration}

${audienceDirective}

Return ONLY valid JSON (no markdown fences):
{
  "allocation": [
    {
      "coin": "SYMBOL",
      "percentage": number,
      "reasoning": "1 short sentence (max 14 words)",
      "target_price": "Scenario context",
      "usd_amount": number
    }
  ],
  "strategy": "2 short sentences (max 35 words) on portfolio structure & disclaimer.",
  "entry_plan": "1-2 short sentences (max 24 words) on phased entry.",
  "exit_plan": "1-2 short sentences (max 24 words) on rebalancing/exits.",
  "risk_management": "1-2 short sentences (max 24 words) on sizing & drawdown limits.",
  "timeline": "Review cadence across ${duration} (max 15 words).",
  "confidence": "N/A"
}

Rules:
- Allocation percentages must sum to 100.
- Include 3-6 assets appropriate for ${risk} risk.
- Include clear non-financial-advice disclaimer inside strategy.`

  try {
    const parsed = await callGeminiJSON<InvestmentPlanResult>(
      prompt,
      (v) => Array.isArray(v.allocation) && v.allocation.length > 0 && typeof v.strategy === "string"
    )
    setCached(cacheKey, parsed)
    return parsed
  } catch (err) {
    return `⚠ ${formatGeminiError(err)}`
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 7 & 8. Chronos-2 / Chronos-3 + PELT + Gemini Forecast Pipeline
// ────────────────────────────────────────────────────────────────────────────

async function fetchBackendJson<T>(path: string, body?: unknown): Promise<T> {
  if (!BACKEND_API_URL) {
    throw new Error(
      "Forecasting backend URL (BACKEND_API_URL) is not configured in environment variables."
    )
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 120_000)
  try {
    const headers: Record<string, string> = {}
    if (body) headers["Content-Type"] = "application/json"
    if (BACKEND_API_SECRET) headers["X-SYNAPSE-Key"] = BACKEND_API_SECRET

    const res = await fetch(`${BACKEND_API_URL}${path}`, {
      method: body ? "POST" : "GET",
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: controller.signal,
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => "")
      throw new Error(detail || `Forecast backend HTTP ${res.status}`)
    }
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

async function generateSingleForecastInterpretation(
  forecast: ChronosForecastResponse,
  experienceLevel?: UserExperienceLevel
): Promise<{ text: string | null; available: boolean; error: string | null }> {
  const audienceDirective = getAudiencePromptDirective(experienceLevel, true)
  const prompt = `Interpret this numerical 24-hour Chronos + PELT forecast.

${audienceDirective}

STRICT RULES:
- Maximum 2 short sentences (under 50 words total).
- Start directly with the insight. Do NOT invent or alter numbers, and do NOT just repeat numbers line-by-line; state what the direction, 10%-90% spread, and PELT regime imply.

Verified Inputs:
- Symbol: ${forecast.symbol}, Spot: $${forecast.currentPrice}, Target: $${forecast.targetPrice} (${forecast.expectedChangePct >= 0 ? "+" : ""}${forecast.expectedChangePct}%)
- Direction: ${forecast.direction}, 10%-90% Cone: $${forecast.quantiles.low[23]} to $${forecast.quantiles.high[23]} (${forecast.uncertaintyAvgPct}% width)
- PELT Regime: ${forecast.regime.summary}`

  try {
    const text = await callGeminiText(prompt, { temperature: 0.2 })
    return { text, available: true, error: null }
  } catch (err) {
    return { text: null, available: false, error: formatGeminiError(err) }
  }
}

async function generateComparisonInterpretation(
  comp: ChronosComparisonResponse,
  experienceLevel?: UserExperienceLevel
): Promise<{ text: string | null; available: boolean; error: string | null }> {
  const audienceDirective = getAudiencePromptDirective(experienceLevel, true)
  const prompt = `Compare these two 24-hour Chronos forecasts + PELT regime + backtest results concisely.

${audienceDirective}

STRICT RULES:
- Maximum 3 short bullet points (under 70 words total).
- Do NOT alter numbers or fabricate metrics.
- Cover only: (1) model agreement/delta, (2) quantile uncertainty & PELT regime, (3) backtest trade-off.

Verified Data:
- Symbol: ${comp.symbol}, Spot: $${comp.currentPrice}, PELT: ${comp.regime.summary}
- Chronos-2: Target $${comp.chronos2.targetPrice} (${comp.chronos2.expectedChangePct}%), Band $${comp.chronos2.quantiles.low[23]}–$${comp.chronos2.quantiles.high[23]}, Latency ${comp.chronos2.metrics.latencyMs}ms, Eval: ${JSON.stringify(comp.chronos2.evaluation || null)}
- Chronos-3: Target $${comp.chronos3.targetPrice} (${comp.chronos3.expectedChangePct}%), Band $${comp.chronos3.quantiles.low[23]}–$${comp.chronos3.quantiles.high[23]}, Latency ${comp.chronos3.metrics.latencyMs}ms, Eval: ${JSON.stringify(comp.chronos3.evaluation || null)}
- Delta: ${JSON.stringify(comp.comparison)}`

  try {
    const text = await callGeminiText(prompt, { temperature: 0.2 })
    return { text, available: true, error: null }
  } catch (err) {
    return { text: null, available: false, error: formatGeminiError(err) }
  }
}

/**
 * Runs Chronos (+ PELT) forecast ONLY. Never invokes Gemini automatically.
 */
export async function getForecastAction(
  symbol: string,
  model: ModelChoice = "chronos-2",
  includeBacktest = true,
  experienceLevel?: UserExperienceLevel,
  includeGemini = false
): Promise<{ ok: true; data: ChronosForecastResponse } | { ok: false; error: string }> {
  try {
    const cleanSymbol = symbol.toUpperCase().endsWith("USDT")
      ? symbol.toUpperCase()
      : `${symbol.toUpperCase()}USDT`

    const forecast = await fetchBackendJson<ChronosForecastResponse>("/api/v1/forecast", {
      symbol: cleanSymbol,
      model,
      include_backtest: includeBacktest,
    })

    if (!includeGemini) {
      return {
        ok: true,
        data: {
          ...forecast,
          geminiInterpretation: null,
          geminiAvailable: false,
          geminiError: null,
        },
      }
    }

    const interp = await generateSingleForecastInterpretation(forecast, experienceLevel)
    return {
      ok: true,
      data: {
        ...forecast,
        geminiInterpretation: interp.text,
        geminiAvailable: interp.available,
        geminiError: interp.error,
      },
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Forecasting service is unavailable."
    return { ok: false, error: msg }
  }
}

/**
 * Runs dual Chronos-2 vs Chronos-3 comparison ONLY. Never invokes Gemini automatically.
 */
export async function compareForecastModelsAction(
  symbol: string,
  includeBacktest = true,
  nWindows = 3,
  experienceLevel?: UserExperienceLevel,
  includeGemini = false
): Promise<{ ok: true; data: ChronosComparisonResponse } | { ok: false; error: string }> {
  try {
    const cleanSymbol = symbol.toUpperCase().endsWith("USDT")
      ? symbol.toUpperCase()
      : `${symbol.toUpperCase()}USDT`

    const comp = await fetchBackendJson<ChronosComparisonResponse>("/api/v1/forecast/compare", {
      symbol: cleanSymbol,
      include_backtest: includeBacktest,
      n_windows: nWindows,
    })

    if (!includeGemini) {
      return {
        ok: true,
        data: {
          ...comp,
          geminiComparison: null,
          geminiAvailable: false,
          geminiError: null,
        },
      }
    }

    const interp = await generateComparisonInterpretation(comp, experienceLevel)
    return {
      ok: true,
      data: {
        ...comp,
        geminiComparison: interp.text,
        geminiAvailable: interp.available,
        geminiError: interp.error,
      },
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Model comparison service is unavailable."
    return { ok: false, error: msg }
  }
}

/**
 * Explicit on-demand Gemini explanation for an already computed single forecast.
 */
export async function explainForecastWithGeminiAction(
  forecast: ChronosForecastResponse,
  experienceLevel?: UserExperienceLevel
): Promise<{ text: string | null; available: boolean; error: string | null }> {
  return generateSingleForecastInterpretation(forecast, experienceLevel)
}

/**
 * Explicit on-demand Gemini explanation for an already computed model comparison.
 */
export async function explainComparisonWithGeminiAction(
  comp: ChronosComparisonResponse,
  experienceLevel?: UserExperienceLevel
): Promise<{ text: string | null; available: boolean; error: string | null }> {
  return generateComparisonInterpretation(comp, experienceLevel)
}

/**
 * Compatibility action used by Portfolio view for quick per-asset forecasting.
 */
export async function getPredictionAction(
  symbol: string,
  currentPrice: number,
  model: ModelChoice = "chronos-2",
  experienceLevel?: UserExperienceLevel
): Promise<ForecastResult> {
  const res = await getForecastAction(symbol, model, false, experienceLevel)
  if (!res.ok) {
    return {
      symbol: symbol.toUpperCase().replace("USDT", ""),
      trend: "NEUTRAL",
      confidence: 0,
      horizon: "24h forecast window",
      targetPrice: currentPrice ? currentPrice.toFixed(2) : "0.00",
      model: model === "chronos-3" ? "Chronos-3" : "Chronos-2",
      modelKey: model,
      modelAvailable: false,
      status: "fallback",
      validationReason: `Forecasting backend unavailable: ${res.error}`,
      geminiAvailable: false,
    }
  }

  const f = res.data
  return {
    symbol: f.ticker,
    trend: f.direction,
    confidence: Math.round(f.confidence * 100),
    horizon: `${f.horizonHours}h (${f.modelMetadata.displayName})`,
    targetPrice: f.targetPrice.toFixed(2),
    currentPrice: f.currentPrice,
    expectedChangePct: f.expectedChangePct,
    model: f.modelMetadata.displayName,
    modelKey: f.modelKey,
    modelAttribution: f.modelMetadata.attribution,
    quantiles: f.quantiles,
    rawPredictions: f.prediction,
    timestamps: f.timestamps,
    regime: f.regime,
    timestamp: f.generatedAt,
    modelAvailable: true,
    stale: f.stale,
    status: f.stale ? "fallback" : "valid",
    validationReason: f.geminiInterpretation || f.regime.summary,
    reasoning: f.geminiInterpretation || undefined,
    geminiAvailable: f.geminiAvailable,
    geminiError: f.geminiError,
    fromCache: f.metrics.cached,
  }
}
