"use server"

import { GoogleGenerativeAI } from "@google/generative-ai"

const GEMINI_ANALYSIS_MODELS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"]
const GEMINI_CHAT_MODELS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"]
const tftApiBase = process.env.TFT_API_URL || "http://127.0.0.1:8000"

type MarketRegime = "bull" | "bear" | "sideways"

type TftInputPoint = {
  time_idx: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  market_volume: number
  market_regime: MarketRegime
}

type TftPredictResponse = {
  prediction: number[]
  trend: "bullish" | "bearish" | "neutral"
  confidence: number
  quantiles: { low: number[]; high: number[] }
  timestamp: string
}

type GeminiValidationResult = {
  isAccurate: boolean
  confidence: number
  reason: string
  fallbackTrend: "BULLISH" | "BEARISH" | "NEUTRAL"
  fallbackTargetPrice: number
}

type HybridModelSignal = {
  prediction: number[]
  trend: "bullish" | "bearish" | "neutral"
  confidence: number
}

type HybridInsightInput = {
  marketData: Array<{
    symbol: string
    currentPrice: number
    changePct: number
    volume: number
    trendSummary: string
  }>
  modelOutput?: HybridModelSignal | null
  userContext: {
    portfolio: Array<{ symbol: string; quantity: number; averageBuy?: number; currentPrice?: number }>
    risk_level: "low" | "medium" | "high"
    investment_duration: "short" | "mid" | "long"
  }
}

type HybridInsightOutput = {
  marketSummary: string
  portfolioAnalysis: string
  strategy: string
  suggestedCoins: string[]
  allocation: Record<string, number>
  riskWarnings: string[]
  confidenceLevel: "low" | "medium" | "high"
}

function clamp01(v: number) {
  if (Number.isNaN(v)) return 0
  return Math.min(1, Math.max(0, v))
}

function parseJsonObject<T>(text: string): T | null {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start === -1 || end === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1)) as T
  } catch {
    return null
  }
}

async function callGeminiWithFallback(
  apiKey: string,
  models: string[],
  prompt: string
): Promise<string> {
  if (!apiKey) {
    throw new Error("Gemini API key is missing")
  }
  const client = new GoogleGenerativeAI(apiKey)
  let lastError = "Unknown Gemini error"

  for (const modelName of models) {
    try {
      const model = client.getGenerativeModel({ model: modelName })
      const result = await model.generateContent(prompt)
      const text = result.response.text()
      if (text && text.trim()) return text
      lastError = `Empty Gemini response from ${modelName}`
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Gemini request failed"
    }
  }
  throw new Error(lastError)
}

async function generateAnalysisText(prompt: string): Promise<string> {
  return await callGeminiWithFallback(
    process.env.GEMINI_API_KEY || "",
    GEMINI_ANALYSIS_MODELS,
    prompt
  )
}

async function generateChatText(prompt: string): Promise<string> {
  return await callGeminiWithFallback(
    process.env.GEMINI_CHAT_API_KEY || process.env.GEMINI_API_KEY || "",
    GEMINI_CHAT_MODELS,
    prompt
  )
}

async function fetchRecentKlines(symbol: string, limit = 72): Promise<TftInputPoint[]> {
  const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1h&limit=${limit}`
  const res = await fetch(url, { cache: "no-store" })
  if (!res.ok) throw new Error("Failed to fetch Binance klines")
  const rows = await res.json() as [number, string, string, string, string, string, number, string, number, string, string, string][]
  const closes = rows.map((r) => parseFloat(r[4]))
  return rows.map((r, idx) => {
    const close = parseFloat(r[4])
    const prev = idx > 0 ? closes[idx - 1] : close
    const delta = prev > 0 ? (close - prev) / prev : 0
    const market_regime: MarketRegime = delta > 0.007 ? "bull" : delta < -0.007 ? "bear" : "sideways"
    return {
      time_idx: idx,
      open: parseFloat(r[1]),
      high: parseFloat(r[2]),
      low: parseFloat(r[3]),
      close,
      volume: parseFloat(r[5]),
      market_volume: parseFloat(r[7]),
      market_regime,
    }
  })
}

async function callTftPredict(symbol: string, points: TftInputPoint[]): Promise<TftPredictResponse> {
  const res = await fetch(`${tftApiBase}/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ symbol, data: points }),
  })
  if (!res.ok) {
    const msg = await res.text().catch(() => "TFT service unavailable")
    throw new Error(msg || "TFT service unavailable")
  }
  return await res.json() as TftPredictResponse
}

export async function analyzePortfolioAction(portfolioData: unknown) {
  try {
    const prompt = `You are a crypto financial advisor. Analyze this portfolio and provide:
1. Overall portfolio health (1 paragraph)
2. Top 3 risks
3. Diversification suggestions
4. One key recommendation

Portfolio: ${JSON.stringify(portfolioData, null, 2)}

Be concise, professional, and use clear bullet points.`
    return await generateAnalysisText(prompt)
  } catch {
    return "⚠ AI analysis unavailable. Check your Gemini API key configuration."
  }
}

export async function getInvestmentPlanAction(budget: number, risk: string, duration: string) {
  try {
    const prompt = `You are a crypto investment strategist. Create an investment plan for:
- Budget: $${budget}
- Risk Level: ${risk}
- Duration: ${duration}

Provide:
1. Recommended coin allocation (with percentages that add up to 100%)
2. Entry strategy
3. Exit/take-profit targets
4. Risk warning

Be specific and concise.`
    return await generateAnalysisText(prompt)
  } catch {
    return "⚠ Investment planner unavailable. Check your Gemini API key."
  }
}

async function validateModelPredictionWithGemini(params: {
  symbol: string
  currentPrice: number
  recentCloses: number[]
  modelPrediction: TftPredictResponse
}): Promise<GeminiValidationResult> {
  const lastModelPrice =
    params.modelPrediction.prediction[params.modelPrediction.prediction.length - 1] ?? params.currentPrice
  const prompt = `You are validating a crypto price forecast.
Return ONLY JSON in this format:
{
  "isAccurate": true/false,
  "confidence": 0 to 1,
  "reason": "short explanation",
  "fallbackTrend": "BULLISH" | "BEARISH" | "NEUTRAL",
  "fallbackTargetPrice": number
}

Rules:
- Never claim certainty.
- Be conservative and risk-aware.
- If model forecast looks unstable or unrealistic vs recent price behavior, set isAccurate=false.

Inputs:
symbol=${params.symbol}
currentPrice=${params.currentPrice}
recentCloses=${JSON.stringify(params.recentCloses)}
modelTrend=${params.modelPrediction.trend}
modelConfidence=${params.modelPrediction.confidence}
modelPrediction=${JSON.stringify(params.modelPrediction.prediction)}
modelLowQ=${JSON.stringify(params.modelPrediction.quantiles.low)}
modelHighQ=${JSON.stringify(params.modelPrediction.quantiles.high)}`

  const text = await generateAnalysisText(prompt)
  const parsed = parseJsonObject<GeminiValidationResult>(text)
  if (!parsed) {
    return {
      isAccurate: false,
      confidence: 0.4,
      reason: "Could not validate model output via Gemini JSON parser.",
      fallbackTrend: "NEUTRAL",
      fallbackTargetPrice: params.currentPrice,
    }
  }

  const normalized: GeminiValidationResult = {
    isAccurate: Boolean(parsed.isAccurate),
    confidence: clamp01(parsed.confidence),
    reason: parsed.reason || "No reason provided",
    fallbackTrend:
      parsed.fallbackTrend === "BULLISH" || parsed.fallbackTrend === "BEARISH" || parsed.fallbackTrend === "NEUTRAL"
        ? parsed.fallbackTrend
        : "NEUTRAL",
    fallbackTargetPrice:
      typeof parsed.fallbackTargetPrice === "number" && Number.isFinite(parsed.fallbackTargetPrice)
        ? parsed.fallbackTargetPrice
        : params.currentPrice,
  }
  return normalized
}

export async function getPredictionAction(symbol: string, currentPrice: number) {
  const cleanSymbol = symbol.toUpperCase().endsWith("USDT") ? symbol.toUpperCase() : `${symbol.toUpperCase()}USDT`
  try {
    const points = await fetchRecentKlines(cleanSymbol)
    const prediction = await callTftPredict(cleanSymbol, points)
    const recentCloses = points.map((p) => p.close).slice(-48)
    const validation = await validateModelPredictionWithGemini({
      symbol: cleanSymbol,
      currentPrice,
      recentCloses,
      modelPrediction: prediction,
    })

    const useModel = validation.isAccurate && validation.confidence >= 0.55
    const modelTarget = prediction.prediction[prediction.prediction.length - 1] ?? currentPrice
    const finalTrend = useModel ? prediction.trend.toUpperCase() : validation.fallbackTrend
    const finalTarget = useModel ? modelTarget : validation.fallbackTargetPrice
    const finalConfidence = useModel ? prediction.confidence : validation.confidence

    return {
      symbol: cleanSymbol.replace("USDT", ""),
      trend: finalTrend,
      confidence: Math.round(clamp01(finalConfidence) * 100),
      horizon: "24h forecast window",
      targetPrice: Number.isFinite(finalTarget) ? finalTarget.toFixed(2) : currentPrice.toFixed(2),
      model: useModel ? "TFT+GeminiValidated" : "GeminiFallback",
      quantiles: prediction.quantiles,
      timestamp: prediction.timestamp,
      modelAvailable: useModel,
      validationReason: validation.reason,
    }
  } catch {
    try {
      const fallbackPrompt = `Provide a cautious crypto directional forecast in JSON only:
{
  "trend": "BULLISH" | "BEARISH" | "NEUTRAL",
  "targetPrice": number,
  "confidence": 0 to 1,
  "reason": "short"
}

symbol=${cleanSymbol}
currentPrice=${currentPrice}
Use uncertainty-aware language and avoid overconfidence.`
      const text = await generateAnalysisText(fallbackPrompt)
      const parsed = parseJsonObject<{
        trend: "BULLISH" | "BEARISH" | "NEUTRAL"
        targetPrice: number
        confidence: number
        reason: string
      }>(text)
      if (parsed) {
        return {
          symbol: cleanSymbol.replace("USDT", ""),
          trend: parsed.trend,
          confidence: Math.round(clamp01(parsed.confidence) * 100),
          horizon: "24h forecast window",
          targetPrice: Number.isFinite(parsed.targetPrice) ? parsed.targetPrice.toFixed(2) : currentPrice.toFixed(2),
          model: "GeminiFallback",
          modelAvailable: false,
          reason: parsed.reason || "TFT unavailable; using Gemini cautious fallback.",
        }
      }
    } catch {
      // Fall through to static safe fallback.
    }
    return {
      symbol: cleanSymbol.replace("USDT", ""),
      trend: "NEUTRAL",
      confidence: 0,
      horizon: "unavailable",
      targetPrice: currentPrice.toFixed(2),
      model: "Unavailable",
      modelAvailable: false,
      reason: "TFT and Gemini prediction unavailable. Using real-time market data only.",
    }
  }
}

export async function getCryptoSentimentAction(headline: string) {
  try {
    const text = await generateAnalysisText(
      `Classify this crypto news as exactly one word - BULLISH, BEARISH, or NEUTRAL: "${headline}"`
    )
    const normalized = text.trim().toUpperCase()
    if (normalized.includes("BULL")) return "BULLISH"
    if (normalized.includes("BEAR")) return "BEARISH"
    return "NEUTRAL"
  } catch {
    return "NEUTRAL"
  }
}

export async function getChatResponseAction(message: string, history: {role: string, content: string}[] = []) {
  try {
    const historyText = history.slice(-6).map(h => `${h.role === "user" ? "User" : "AI"}: ${h.content}`).join("\n")
    const prompt = `You are SYNAPSE AI, an expert crypto financial assistant. Be concise, insightful and professional. Use emojis sparingly.

${historyText ? `Previous context:\n${historyText}\n\n` : ""}User: ${message}`
    return await generateChatText(prompt)
  } catch {
    return "I'm having trouble connecting right now. Please try again in a moment."
  }
}

function fallbackHybridOutput(): HybridInsightOutput {
  return {
    marketSummary: "Live market data is mixed and should be treated as primary input for any decision.",
    portfolioAnalysis: "Portfolio analysis is currently limited due to AI response parsing failure.",
    strategy: "Use phased entries, position sizing, and strict stop-loss discipline until signal quality improves.",
    suggestedCoins: [],
    allocation: {},
    riskWarnings: [
      "Uncertainty is elevated; avoid over-concentration.",
      "Do not treat model projections as guaranteed outcomes.",
    ],
    confidenceLevel: "low",
  }
}

export async function getHybridInvestmentInsightAction(input: HybridInsightInput): Promise<HybridInsightOutput> {
  try {
    const modelSignal = input.modelOutput
      ? {
          ...input.modelOutput,
          confidence: clamp01(input.modelOutput.confidence),
          strength: input.modelOutput.confidence >= 0.6 ? "usable_weak_signal" : "very_weak_ignore_mostly",
        }
      : null

    const prompt = `You are a professional crypto investment analyst.
Return ONLY valid JSON matching this exact schema:
{
  "marketSummary": "string",
  "portfolioAnalysis": "string",
  "strategy": "string",
  "suggestedCoins": ["string"],
  "allocation": {"COIN": number},
  "riskWarnings": ["string"],
  "confidenceLevel": "low" | "medium" | "high"
}

Hard rules:
- Real-time market data is primary truth.
- Model output is optional and weak signal only.
- If model confidence < 0.6, mostly ignore model.
- Never claim certainty.
- Include uncertainty and risks.
- Never fabricate numbers.
- Professional, analytical, risk-aware tone.
- No hype language.

Inputs:
Market data (primary): ${JSON.stringify(input.marketData)}
User context: ${JSON.stringify(input.userContext)}
Optional model signal (weak): ${JSON.stringify(modelSignal)}`

    const text = await generateAnalysisText(prompt)
    const parsed = parseJsonObject<HybridInsightOutput>(text)
    if (!parsed) return fallbackHybridOutput()

    const safe = {
      marketSummary: parsed.marketSummary || fallbackHybridOutput().marketSummary,
      portfolioAnalysis: parsed.portfolioAnalysis || fallbackHybridOutput().portfolioAnalysis,
      strategy: parsed.strategy || fallbackHybridOutput().strategy,
      suggestedCoins: Array.isArray(parsed.suggestedCoins) ? parsed.suggestedCoins.slice(0, 10) : [],
      allocation: typeof parsed.allocation === "object" && parsed.allocation ? parsed.allocation : {},
      riskWarnings: Array.isArray(parsed.riskWarnings) ? parsed.riskWarnings : [],
      confidenceLevel:
        parsed.confidenceLevel === "low" || parsed.confidenceLevel === "medium" || parsed.confidenceLevel === "high"
          ? parsed.confidenceLevel
          : "low" as const,
    }
    return safe
  } catch {
    return fallbackHybridOutput()
  }
}
