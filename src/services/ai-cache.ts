/**
 * Daily AI Output Cache
 * - Stores results per type/params per calendar day
 * - Serverless-safe: pairs an in-memory bounded Map with os.tmpdir() on Vercel
 *   (read-only process.cwd()) or .next/cache/ai locally.
 */

import fs from "fs"
import os from "os"
import path from "path"

const CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "synapse-ai-cache")
  : path.join(process.cwd(), ".next", "cache", "ai")

const MAX_MEMORY_ENTRIES = 120
const memoryCache = new Map<string, { date: string; value: unknown }>()

function ensureDir() {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true })
  } catch {
    // Ignore directory creation failures gracefully
  }
}

/** Today's date string — YYYY-MM-DD using IST (UTC+5:30) */
function todayStr(): string {
  const now = new Date()
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000)
  return ist.toISOString().slice(0, 10)
}

/** Build a stable hash from a string for cache key generation */
function hashStr(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h).toString(36)
}

/** Build a daily cache key */
export function buildCacheKey(type: string, ...parts: string[]): string {
  const paramHash = hashStr(parts.join("|"))
  return `${type}_${paramHash}_${todayStr()}`
}

/** Get a cached value (returns null if miss or expired day) */
export function getCached<T>(key: string): T | null {
  const today = todayStr()
  const mem = memoryCache.get(key)
  if (mem) {
    if (mem.date === today) return mem.value as T
    memoryCache.delete(key)
  }

  ensureDir()
  const file = path.join(CACHE_DIR, `${key}.json`)
  try {
    if (!fs.existsSync(file)) return null
    const raw = fs.readFileSync(file, "utf-8")
    const parsed = JSON.parse(raw) as { date: string; value: T }
    if (parsed.date !== today) {
      fs.unlinkSync(file)
      return null
    }
    memoryCache.set(key, { date: today, value: parsed.value })
    return parsed.value
  } catch {
    return null
  }
}

/** Store a value in the daily cache */
export function setCached<T>(key: string, value: T): void {
  const today = todayStr()
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldest = memoryCache.keys().next().value
    if (oldest) memoryCache.delete(oldest)
  }
  memoryCache.set(key, { date: today, value })

  ensureDir()
  const file = path.join(CACHE_DIR, `${key}.json`)
  try {
    fs.writeFileSync(file, JSON.stringify({ date: today, value }), "utf-8")
  } catch {
    // Silently ignore write failures on read-only environments
  }
}

/** Clean up old cache files (entries older than today) */
export function pruneOldCache(): void {
  ensureDir()
  const today = todayStr()
  for (const [k, v] of memoryCache.entries()) {
    if (v.date !== today) memoryCache.delete(k)
  }
  try {
    const files = fs.readdirSync(CACHE_DIR)
    for (const f of files) {
      if (!f.endsWith(".json")) continue
      const dateMatch = f.match(/(\d{4}-\d{2}-\d{2})\.json$/)
      if (dateMatch && dateMatch[1] !== today) {
        fs.unlinkSync(path.join(CACHE_DIR, f))
      }
    }
  } catch {
    // Ignore errors during pruning
  }
}
