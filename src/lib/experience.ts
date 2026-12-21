export type UserExperienceLevel = "new" | "intermediate" | "professional"

export const DEFAULT_EXPERIENCE_LEVEL: UserExperienceLevel = "intermediate"

export interface ExperienceOption {
  value: UserExperienceLevel
  label: string
  badge: string
  description: string
}

export const EXPERIENCE_LEVEL_OPTIONS: ExperienceOption[] = [
  {
    value: "new",
    label: "New",
    badge: "Beginner-friendly",
    description:
      "Plain-English explanations that define key terms (regimes, quantiles, risk) clearly without heavy jargon.",
  },
  {
    value: "intermediate",
    label: "Intermediate",
    badge: "Default",
    description:
      "Balanced market analysis using standard trading & portfolio concepts with clear, actionable reasoning.",
  },
  {
    value: "professional",
    label: "Professional",
    badge: "Quant / Desk",
    description:
      "Concise, high-signal institutional commentary covering volatility dispersion, tail quantiles, and liquidity structure.",
  },
]

export function normalizeExperienceLevel(value: unknown): UserExperienceLevel {
  if (typeof value !== "string") return DEFAULT_EXPERIENCE_LEVEL
  const lower = value.trim().toLowerCase()
  if (lower === "new" || lower === "beginner") return "new"
  if (lower === "professional" || lower === "pro" || lower === "expert") return "professional"
  if (lower === "intermediate" || lower === "intermidiate") return "intermediate"
  return DEFAULT_EXPERIENCE_LEVEL
}

export function formatExperienceLabel(level?: UserExperienceLevel): string {
  const normalized = normalizeExperienceLevel(level)
  if (normalized === "new") return "New"
  if (normalized === "professional") return "Professional"
  return "Intermediate"
}

/**
 * Tailors a SINGLE Gemini API prompt to the user's selected category
 * without issuing multiple requests.
 *
 * `compact = true` (default across all dashboard/card outputs) enforces crisp,
 * low-verbosity answers with zero greeting slop. `compact = false` is reserved
 * for the dedicated AI Assistant chat section (/chat).
 */
export function getAudiencePromptDirective(
  level?: UserExperienceLevel,
  compact = true
): string {
  const normalized = normalizeExperienceLevel(level)
  const brevityBlock = compact
    ? [
        "ANTI-SLOP BREVITY RULES:",
        "- NEVER use greetings ('Welcome!', 'I am SYNAPSE AI', 'Let's break down', 'Sure!').",
        "- Be brief, direct, and grounded ONLY in the card context.",
        "- Do NOT restate every obvious price/percentage already visible in the UI.",
      ].join("\n")
    : "Provide well-structured, comprehensive markdown suitable for an interactive AI chat conversation."

  if (normalized === "new") {
    return [
      "AUDIENCE CATEGORY: NEW / BEGINNER TRADER.",
      "- Use simple, plain English with zero unnecessary jargon.",
      compact
        ? "- Clarify technical ideas in a quick parenthetical (3-5 words max), never full textbook paragraphs."
        : "- Briefly clarify technical concepts clearly when needed.",
      brevityBlock,
    ].join("\n")
  }
  if (normalized === "professional") {
    return [
      "AUDIENCE CATEGORY: PROFESSIONAL / QUANT.",
      "- Use crisp trading-desk language (quantile skew, volatility spread, regime persistence, liquidity depth).",
      "- Skip beginner definitions completely.",
      brevityBlock,
    ].join("\n")
  }
  return [
    "AUDIENCE CATEGORY: INTERMEDIATE INVESTOR.",
    "- Use clear, balanced market analysis without over-explaining basics or adding filler.",
    brevityBlock,
  ].join("\n")
}
