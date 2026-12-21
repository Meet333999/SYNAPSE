import { GoogleGenerativeAI } from "@google/generative-ai"

/**
 * Centralized Gemini AI Service for SYNAPSE 2.0
 *
 * Uses a single GEMINI_API_KEY and GEMINI_MODEL configured in environment variables.
 * Never exposes credentials to client code. Never fabricates responses on failure.
 */

export type GeminiErrorCode =
  | "NOT_CONFIGURED"
  | "INVALID_KEY"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "INVALID_RESPONSE"
  | "API_ERROR"

export class GeminiServiceError extends Error {
  code: GeminiErrorCode
  userMessage: string

  constructor(code: GeminiErrorCode, userMessage: string, detail?: string) {
    super(detail || userMessage)
    this.name = "GeminiServiceError"
    this.code = code
    this.userMessage = userMessage
  }
}

export interface GeminiCallOptions {
  timeoutMs?: number
  useCache?: boolean
  cacheTtlMs?: number
  temperature?: number
}

const DEFAULT_MODEL = "gemini-3.5-flash-lite"
const DEFAULT_TIMEOUT_MS = 30_000
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000
const MAX_CACHE_ENTRIES = 100

const responseCache = new Map<string, { value: string; expiresAt: number }>()

function setBoundedCache(key: string, value: string, ttlMs: number) {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value
    if (oldestKey) responseCache.delete(oldestKey)
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs })
}

function hashPrompt(input: string): string {
  let h = 0
  for (let i = 0; i < input.length; i++) {
    h = (h << 5) - h + input.charCodeAt(i)
    h |= 0
  }
  return `gem_${Math.abs(h).toString(36)}_${input.length}`
}

export function getGeminiConfig(): { configured: boolean; model: string } {
  const key = (process.env.GEMINI_API_KEY || "").trim()
  const model = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL
  return {
    configured: key.length > 0,
    model,
  }
}

function getApiKeyOrThrow(): { apiKey: string; modelName: string } {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim()
  const modelName = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL
  if (!apiKey) {
    throw new GeminiServiceError(
      "NOT_CONFIGURED",
      "Gemini API is not configured. Add GEMINI_API_KEY to your environment configuration."
    )
  }
  return { apiKey, modelName }
}

function classifyGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err
  const msg = err instanceof Error ? err.message : String(err)
  const lower = msg.toLowerCase()

  if (lower.includes("timed out") || lower.includes("abort")) {
    return new GeminiServiceError(
      "TIMEOUT",
      "Gemini request timed out. Please try again in a moment.",
      msg
    )
  }
  if (
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("resource_exhausted")
  ) {
    return new GeminiServiceError(
      "RATE_LIMITED",
      "Gemini API rate limit or quota reached. Please wait a moment and try again.",
      msg
    )
  }
  if (
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("permission_denied") ||
    lower.includes("401") ||
    lower.includes("403")
  ) {
    return new GeminiServiceError(
      "INVALID_KEY",
      "Gemini API key was rejected. Verify GEMINI_API_KEY and GEMINI_MODEL.",
      msg
    )
  }
  return new GeminiServiceError(
    "API_ERROR",
    "Gemini AI service is temporarily unavailable.",
    msg
  )
}

export function extractJSON<T>(rawText: string): T | null {
  if (!rawText) return null
  const stripped = rawText
    .replace(/```(?:json)?\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim()

  const objStart = stripped.indexOf("{")
  const objEnd = stripped.lastIndexOf("}")
  const arrStart = stripped.indexOf("[")
  const arrEnd = stripped.lastIndexOf("]")

  let candidate = ""
  if (objStart !== -1 && objEnd > objStart && (arrStart === -1 || objStart < arrStart)) {
    candidate = stripped.slice(objStart, objEnd + 1)
  } else if (arrStart !== -1 && arrEnd > arrStart) {
    candidate = stripped.slice(arrStart, arrEnd + 1)
  } else {
    return null
  }

  try {
    return JSON.parse(candidate) as T
  } catch {
    return null
  }
}

/**
 * Core text call to the centralized Gemini service with timeout, caching,
 * and normalized error handling.
 */
export async function callGeminiText(
  prompt: string,
  options: GeminiCallOptions = {}
): Promise<string> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    useCache = true,
    cacheTtlMs = DEFAULT_CACHE_TTL_MS,
    temperature = 0.25,
  } = options

  const { apiKey, modelName } = getApiKeyOrThrow()
  const cacheKey = hashPrompt(`${modelName}::${temperature}::${prompt}`)

  if (useCache) {
    const cached = responseCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value
    }
  }

  const client = new GoogleGenerativeAI(apiKey)
  const model = client.getGenerativeModel({
    model: modelName,
    generationConfig: { temperature },
  })

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new GeminiServiceError("TIMEOUT", "Gemini request timed out."))
      }, timeoutMs)
    })

    const result = await Promise.race([
      model.generateContent(prompt),
      timeoutPromise,
    ])

    const text = result.response.text()?.trim()
    if (!text) {
      throw new GeminiServiceError(
        "INVALID_RESPONSE",
        "Gemini returned an empty response."
      )
    }

    if (useCache) {
      setBoundedCache(cacheKey, text, cacheTtlMs)
    }

    return text
  } catch (err) {
    throw classifyGeminiError(err)
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * Structured JSON call to Gemini with validation.
 */
export async function callGeminiJSON<T>(
  prompt: string,
  validator?: (value: T) => boolean,
  options: GeminiCallOptions = {}
): Promise<T> {
  const raw = await callGeminiText(prompt, options)
  const parsed = extractJSON<T>(raw)
  if (!parsed) {
    throw new GeminiServiceError(
      "INVALID_RESPONSE",
      "Gemini returned an unexpected format that could not be parsed."
    )
  }
  if (validator && !validator(parsed)) {
    throw new GeminiServiceError(
      "INVALID_RESPONSE",
      "Gemini response did not match the expected schema."
    )
  }
  return parsed
}

export function formatGeminiError(err: unknown): string {
  const classified = classifyGeminiError(err)
  return classified.userMessage
}
