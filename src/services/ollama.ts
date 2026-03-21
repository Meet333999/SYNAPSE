/**
 * Ollama Local LLM Service
 * POST http://localhost:11434/api/generate
 * Model: llama3.1:8b
 */

const OLLAMA_BASE = process.env.OLLAMA_URL || "http://localhost:11434"
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.1:8b"
const MAX_RETRIES = 3
const TIMEOUT_MS = 90_000 // 90 seconds — local models can be slow on startup

// Simple in-memory cache (keyed by prompt, 5-min TTL)
const responseCache = new Map<string, { result: string; expiresAt: number }>()
const CACHE_TTL_MS = 5 * 60 * 1000

function getCacheKey(prompt: string): string {
  let hash = 0
  for (let i = 0; i < prompt.length; i++) {
    hash = (hash << 5) - hash + prompt.charCodeAt(i)
    hash |= 0
  }
  return `ollama_${hash}`
}

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Core Ollama call with retries, timeout, and caching.
 * Returns raw text response from LLM.
 */
export async function callOllama(
  prompt: string,
  options: { useCache?: boolean; temperature?: number } = {}
): Promise<string> {
  const { useCache = true, temperature = 0.2 } = options
  const cacheKey = getCacheKey(prompt)

  if (useCache) {
    const cached = responseCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result
    }
  }

  let lastError = "Ollama request failed"

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetchWithTimeout(
        `${OLLAMA_BASE}/api/generate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: OLLAMA_MODEL,
            prompt,
            stream: false,
            options: { temperature, num_predict: 500, num_ctx: 2048 },
          }),
        },
        TIMEOUT_MS
      )

      if (!res.ok) {
        const body = await res.text().catch(() => "")
        lastError = `Ollama HTTP ${res.status}: ${body.slice(0, 200)}`
        if (res.status >= 500 && attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, 1500 * attempt))
          continue
        }
        throw new Error(lastError)
      }

      const data = await res.json() as { response?: string; error?: string }
      if (data.error) throw new Error(data.error)
      const text = data.response?.trim() ?? ""

      if (!text) {
        lastError = "Ollama returned an empty response"
        if (attempt < MAX_RETRIES) continue
        throw new Error(lastError)
      }

      if (useCache) {
        responseCache.set(cacheKey, { result: text, expiresAt: Date.now() + CACHE_TTL_MS })
      }

      return text
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        lastError = `Ollama timed out after ${TIMEOUT_MS / 1000}s (model may still be loading)`
      } else {
        lastError = err instanceof Error ? err.message : String(err)
      }
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 1500 * attempt))
      }
    }
  }

  throw new Error(lastError)
}

/**
 * Call Ollama and parse JSON from the response.
 * Extracts the first valid JSON object from the text.
 * Throws on failure so callers can handle errors explicitly.
 */
export async function callOllamaJSON<T>(
  prompt: string,
  options: { useCache?: boolean; temperature?: number } = {}
): Promise<T | null> {
  const text = await callOllama(prompt, options)
  return extractJSON<T>(text)
}

/** Extract first valid JSON object from a string */
export function extractJSON<T>(text: string): T | null {
  // Strip markdown code fences that Ollama sometimes adds
  const stripped = text.replace(/```(?:json)?\s*/gi, "").replace(/```\s*/g, "").trim()
  const start = stripped.indexOf("{")
  const end = stripped.lastIndexOf("}")
  if (start === -1 || end === -1 || end <= start) return null
  try {
    return JSON.parse(stripped.slice(start, end + 1)) as T
  } catch {
    return null
  }
}

/** Check if Ollama is reachable */
export async function isOllamaAvailable(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${OLLAMA_BASE}/api/tags`, {}, 5000)
    return res.ok
  } catch {
    return false
  }
}

export function formatOllamaError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (msg.includes("ECONNREFUSED") || msg.includes("fetch failed")) {
    return "⚠ Ollama is not running. Please start Ollama with `ollama serve` and ensure llama3.1:8b is pulled."
  }
  if (msg.includes("timed out")) {
    return "⚠ Ollama response timed out. The model may still be loading — please try again in a moment."
  }
  if (msg.includes("model") && msg.includes("not found")) {
    return "⚠ Model llama3.1:8b not found. Run: ollama pull llama3.1:8b"
  }
  return "⚠ Local AI unavailable. Please try again later."
}
