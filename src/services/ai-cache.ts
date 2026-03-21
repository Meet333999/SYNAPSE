/**
 * Daily AI Output Cache
 * - Stores results per type/params per calendar day
 * - Key format: {type}_{hash}_{YYYY-MM-DD}
 * - Uses Node.js fs module (server-side only — works in server actions)
 */

import fs from "fs"
import path from "path"

const CACHE_DIR = path.join(process.cwd(), ".next", "cache", "ai")

function ensureDir() {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true })
  } catch {
    // Silently ignore if directory creation fails (e.g., read-only environment)
  }
}

/** Today's date string — YYYY-MM-DD using IST (UTC+5:30) */
function todayStr(): string {
  const now = new Date()
  // Offset to IST (+5:30 = 330 min)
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
  ensureDir()
  const file = path.join(CACHE_DIR, `${key}.json`)
  try {
    if (!fs.existsSync(file)) return null
    const raw = fs.readFileSync(file, "utf-8")
    const parsed = JSON.parse(raw) as { date: string; value: T }
    // Double-check date matches (key already contains date, but safety check)
    if (parsed.date !== todayStr()) {
      fs.unlinkSync(file)
      return null
    }
    return parsed.value
  } catch {
    return null
  }
}

/** Store a value in the daily cache */
export function setCached<T>(key: string, value: T): void {
  ensureDir()
  const file = path.join(CACHE_DIR, `${key}.json`)
  try {
    fs.writeFileSync(file, JSON.stringify({ date: todayStr(), value }), "utf-8")
  } catch {
    // Silently ignore write failures
  }
}

/** Clean up old cache files (entries older than today) */
export function pruneOldCache(): void {
  ensureDir()
  const today = todayStr()
  try {
    const files = fs.readdirSync(CACHE_DIR)
    for (const f of files) {
      if (!f.endsWith(".json")) continue
      // Key format: type_hash_YYYY-MM-DD.json — extract date from filename
      const dateMatch = f.match(/(\d{4}-\d{2}-\d{2})\.json$/)
      if (dateMatch && dateMatch[1] !== today) {
        fs.unlinkSync(path.join(CACHE_DIR, f))
      }
    }
  } catch {
    // Ignore errors during pruning
  }
}
