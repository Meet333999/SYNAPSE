"use client"

import { useState, useRef, useEffect } from "react"
import { Sparkles, SendHorizontal, Loader2, X, MessageCircleQuestion } from "lucide-react"
import ReactMarkdown from "react-markdown"
import { askContextualFollowUpAction } from "@/app/actions"
import { useAuth } from "@/context/AuthContext"
import { type UserExperienceLevel } from "@/lib/experience"
import { cn } from "@/lib/utils"

export interface FollowUpEntry {
  id: string
  question: string
  answer?: string
  error?: string
  pending?: boolean
}

export function AskAiTriggerButton({
  open,
  loading = false,
  onClick,
  compact = false,
}: {
  open: boolean
  loading?: boolean
  onClick: () => void
  compact?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-loading={loading}
      aria-expanded={open}
      className={cn(
        "btn-gemini-glow",
        compact ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-xs"
      )}
    >
      <span className="btn-gemini-glow-inner">
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Sparkles className="h-3.5 w-3.5" />
        )}
        {open ? "Close Ask AI" : "Ask AI"}
      </span>
    </button>
  )
}

export function ContextualAskAiDrawer({
  open,
  title,
  contextSummary,
  audienceLevel,
  onBusyChange,
  className,
}: {
  open: boolean
  title: string
  contextSummary: string
  audienceLevel?: UserExperienceLevel
  onBusyChange?: (busy: boolean) => void
  className?: string
}) {
  const { experienceLevel: authLevel } = useAuth()
  const activeLevel = audienceLevel || authLevel
  const [question, setQuestion] = useState("")
  const [entries, setEntries] = useState<FollowUpEntry[]>([])
  const [asking, setAsking] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const latestEntryRef = useRef<HTMLDivElement>(null)
  const seqRef = useRef(0)

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60)
      return () => window.clearTimeout(t)
    }
  }, [open])

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = question.trim()
    if (!trimmed || asking) return

    seqRef.current += 1
    const entryId = `qa_${seqRef.current}`
    setQuestion("")
    setAsking(true)
    onBusyChange?.(true)

    const history = entries.flatMap((it) => {
      const turns: Array<{ role: "user" | "ai"; content: string }> = [
        { role: "user", content: it.question },
      ]
      if (it.answer && !it.error) {
        turns.push({ role: "ai", content: it.answer })
      }
      return turns
    })

    setEntries((prev) => [...prev, { id: entryId, question: trimmed, pending: true }])

    const res = await askContextualFollowUpAction({
      title,
      contextSummary,
      question: trimmed,
      history,
      experienceLevel: activeLevel,
    })

    setEntries((prev) =>
      prev.map((it) =>
        it.id === entryId
          ? {
              ...it,
              pending: false,
              answer: res.error ? undefined : res.text,
              error: res.error,
            }
          : it
      )
    )
    setAsking(false)
    onBusyChange?.(false)
    window.setTimeout(() => {
      latestEntryRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    }, 60)
  }

  if (!open && entries.length === 0) return null

  return (
    <div
      className={cn(
        "border-b border-border bg-secondary/30 px-5 md:px-6 py-4 space-y-3 animate-scale-in",
        className
      )}
    >
      {open && (
        <form onSubmit={submitQuestion} className="flex items-center gap-2">
          <div className="relative flex-1">
            <MessageCircleQuestion className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask Gemini a question about ${title}…`}
              disabled={asking}
              className="w-full h-10 pl-10 pr-3.5 rounded-full bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
            />
          </div>
          <button
            type="submit"
            disabled={!question.trim() || asking}
            data-loading={asking}
            className="btn-gemini-glow h-10 px-4 text-xs disabled:opacity-45"
          >
            <span className="btn-gemini-glow-inner">
              {asking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SendHorizontal className="h-3.5 w-3.5" />
              )}
              Ask
            </span>
          </button>
        </form>
      )}

      {entries.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="type-card-label text-muted-foreground">
              Contextual Follow-Up Answers
            </span>
            <button
              type="button"
              onClick={() => setEntries([])}
              className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              <X className="h-3 w-3" /> Clear
            </button>
          </div>

          <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
            {entries.map((entry, idx) => (
              <div
                key={entry.id}
                ref={idx === entries.length - 1 ? latestEntryRef : undefined}
                className="rounded-xl border border-border bg-card/90 p-3.5 space-y-2 animate-scale-in"
              >
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-secondary text-muted-foreground font-data">
                    Q
                  </span>
                  <span>{entry.question}</span>
                </p>

                {entry.pending ? (
                  <div aria-busy="true" className="space-y-2 pt-1">
                    <div aria-hidden="true" className="skeleton skeleton--text w-[78%]" />
                    <div aria-hidden="true" className="skeleton skeleton--text-sm w-[52%]" />
                  </div>
                ) : entry.error ? (
                  <p className="text-xs text-rose-500">{entry.error}</p>
                ) : (
                  <div className="type-body-sm text-foreground/90 leading-[1.65] pl-1">
                    <ReactMarkdown
                      components={{
                        p: (props) => <p className="mb-2 last:mb-0" {...props} />,
                        ul: (props) => <ul className="list-disc pl-5 space-y-1 mb-2" {...props} />,
                        ol: (props) => <ol className="list-decimal pl-5 space-y-1 mb-2" {...props} />,
                        strong: (props) => <strong className="font-semibold text-foreground" {...props} />,
                      }}
                    >
                      {entry.answer || ""}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
