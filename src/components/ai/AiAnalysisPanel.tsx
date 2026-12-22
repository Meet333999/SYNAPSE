"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Sparkles, CheckCircle2, ArrowRight, X, Target } from "lucide-react"
import ReactMarkdown from "react-markdown"
import { useAuth } from "@/context/AuthContext"
import { formatExperienceLabel, type UserExperienceLevel } from "@/lib/experience"
import { AskAiTriggerButton, ContextualAskAiDrawer } from "@/components/ai/ContextualAskAi"
import { cn } from "@/lib/utils"

export interface AiInsightSection {
  title: string
  items?: string[]
  text?: string
  tone?: "neutral" | "positive" | "warning" | "negative"
}

export interface AiAnalysisPanelProps {
  title: string
  subtitle?: string
  badge?: string
  audienceLevel?: UserExperienceLevel
  summary?: string
  markdown?: string
  sections?: AiInsightSection[]
  pills?: Array<{ label: string; value: string; tone?: "positive" | "negative" | "neutral" }>
  fromCache?: boolean
  error?: string | null
  autoFocus?: boolean
  onClose?: () => void
  className?: string
}

export function AiAnalysisPanel({
  title,
  subtitle = "Grounded Gemini Intelligence",
  badge = "Gemini",
  audienceLevel,
  summary,
  markdown,
  sections,
  pills,
  fromCache,
  error,
  autoFocus = true,
  onClose,
  className,
}: AiAnalysisPanelProps) {
  const { experienceLevel: authLevel } = useAuth()
  const activeLevel = audienceLevel || authLevel

  const [askOpen, setAskOpen] = useState(false)
  const [askBusy, setAskBusy] = useState(false)

  const sectionRef = useRef<HTMLElement>(null)
  const contentSignature = `${title}|${summary ?? ""}|${markdown ?? ""}|${error ?? ""}|${sections?.length ?? 0}`

  useEffect(() => {
    if (!autoFocus || !sectionRef.current) return
    const el = sectionRef.current
    el.classList.remove("ai-output-focus")
    void el.offsetWidth
    el.classList.add("ai-output-focus")

    const timer = window.setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
    }, 60)
    return () => window.clearTimeout(timer)
  }, [autoFocus, contentSignature])

  const contextSummary = useMemo(() => {
    const parts: string[] = [`Title: ${title}`, `Subtitle: ${subtitle}`]
    if (pills?.length) {
      parts.push(`Signals: ${pills.map((p) => `${p.label}=${p.value}`).join(", ")}`)
    }
    if (summary) parts.push(`Summary: ${summary}`)
    if (markdown) parts.push(`Body:\n${markdown}`)
    if (sections?.length) {
      for (const s of sections) {
        if (s.text) parts.push(`${s.title}: ${s.text}`)
        if (s.items?.length) parts.push(`${s.title}:\n- ${s.items.join("\n- ")}`)
      }
    }
    return parts.join("\n\n").slice(0, 6000)
  }, [title, subtitle, pills, summary, markdown, sections])

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      className={cn(
        "surface-card ai-output-card overflow-hidden outline-none",
        autoFocus && "ai-output-focus",
        error && "border-rose-500/40",
        className
      )}
    >
      {/* Header Band */}
      <div className="ai-output-header px-5 md:px-6 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="ai-header-icon h-9 w-9 rounded-xl bg-secondary border border-border flex items-center justify-center shrink-0">
            <Sparkles className="ai-sparkle-icon h-4 w-4 text-cyan-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="type-card-title text-foreground">{title}</h3>
              <span className="text-xs font-data font-semibold px-2.5 py-0.5 rounded-full bg-secondary border border-border text-foreground/85">
                {badge}
              </span>
              <span className="ai-level-pill text-xs font-data font-medium px-2.5 py-0.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                {formatExperienceLabel(activeLevel)}
              </span>
              {fromCache && (
                <span className="text-xs font-data px-2.5 py-0.5 rounded-full bg-secondary text-muted-foreground">
                  Cached today
                </span>
              )}
            </div>
            <p className="type-meta text-muted-foreground mt-0.5">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {!error && (
            <AskAiTriggerButton
              open={askOpen}
              loading={askBusy}
              onClick={() => setAskOpen((o) => !o)}
            />
          )}

          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close AI analysis"
              className="p-2 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Contextual Follow-Up Input & Q&A (keeps original output unaltered) */}
      {!error && (
        <ContextualAskAiDrawer
          key={contentSignature}
          open={askOpen}
          title={title}
          contextSummary={contextSummary}
          audienceLevel={activeLevel}
          onBusyChange={setAskBusy}
        />
      )}

      {/* Body (Original Output Preserved Intact) */}
      <div className="p-5 md:p-6 space-y-5">
        {error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 type-body-sm text-rose-500">
            {error}
          </div>
        ) : (
          <>
            {/* Optional Signal Pills */}
            {pills && pills.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pills.map((pill) => (
                  <div
                    key={pill.label}
                    className={cn(
                      "px-3.5 py-1.5 rounded-full border text-sm font-medium inline-flex items-center gap-2",
                      pill.tone === "positive"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                        : pill.tone === "negative"
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-500"
                        : "border-border bg-secondary/70 text-foreground"
                    )}
                  >
                    <span className="text-xs text-muted-foreground">{pill.label}:</span>
                    <span className="font-data font-semibold">{pill.value}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Executive Summary Callout */}
            {summary && (
              <div className="surface-inset p-4 md:p-5 border-l-4 border-l-cyan-500">
                <p className="type-card-label text-muted-foreground mb-2">Executive Summary</p>
                <p className="type-body text-foreground/95 leading-[1.7]">{summary}</p>
              </div>
            )}

            {/* Markdown Body */}
            {markdown && (
              <div className="surface-inset p-4 md:p-5 type-body-sm text-foreground/90 space-y-3 leading-[1.7]">
                <ReactMarkdown
                  components={{
                    h1: (props) => <h4 className="type-section-title text-foreground mt-2 mb-1" {...props} />,
                    h2: (props) => <h4 className="type-card-title text-foreground mt-2 mb-1" {...props} />,
                    h3: (props) => <h5 className="text-sm font-semibold text-foreground mt-2 mb-1" {...props} />,
                    p: (props) => <p className="mb-2.5 last:mb-0 leading-[1.7]" {...props} />,
                    ul: (props) => <ul className="list-disc pl-5 space-y-1.5 mb-2.5" {...props} />,
                    ol: (props) => <ol className="list-decimal pl-5 space-y-1.5 mb-2.5" {...props} />,
                    strong: (props) => <strong className="font-semibold text-foreground" {...props} />,
                  }}
                >
                  {markdown}
                </ReactMarkdown>
              </div>
            )}

            {/* Structured Sub-Cards */}
            {sections && sections.length > 0 && (
              <div className={cn("grid grid-cols-1 gap-4", sections.length > 1 && "md:grid-cols-2")}>
                {sections.map((sec) => (
                  <div key={sec.title} className="surface-inset p-4 md:p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Target
                        className={cn(
                          "h-4 w-4 shrink-0",
                          sec.tone === "positive"
                            ? "text-emerald-500"
                            : sec.tone === "negative"
                            ? "text-rose-500"
                            : sec.tone === "warning"
                            ? "text-amber-500"
                            : "text-cyan-500"
                        )}
                      />
                      <h4 className="type-card-title text-foreground">{sec.title}</h4>
                    </div>

                    {sec.text && (
                      <p className="type-body-sm text-foreground/85 leading-[1.65]">{sec.text}</p>
                    )}

                    {sec.items && sec.items.length > 0 && (
                      <ul className="space-y-2.5">
                        {sec.items.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 rounded-xl bg-card/80 border border-border/80 px-3.5 py-2.5 type-body-sm text-foreground/90 leading-[1.55]"
                          >
                            {sec.tone === "positive" ? (
                              <ArrowRight className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4 text-cyan-500 shrink-0 mt-0.5" />
                            )}
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
