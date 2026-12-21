"use client"

import { useState, useRef, useEffect } from "react"
import { Send, Bot, User, Zap, Loader2, Trash2, Sparkles } from "lucide-react"
import ReactMarkdown from "react-markdown"
import { getChatResponseAction, getAIStatusAction } from "@/app/actions"
import { useAuth } from "@/context/AuthContext"
import { formatExperienceLabel } from "@/lib/experience"
import { cn } from "@/lib/utils"

type Message = {
  id: string
  role: "user" | "ai"
  content: string
  ts: Date
  error?: boolean
}

const STARTERS = [
  "How should I interpret a widening Chronos quantile cone?",
  "Explain how PELT changepoint detection classifies market regimes",
  "What risk metrics matter most for a concentrated BTC/ETH portfolio?",
  "Compare trend-following vs. DCA sizing during neutral regimes",
]

function MarkdownBody({ content }: { content: string }) {
  return (
    <div className="text-sm leading-relaxed space-y-2.5 break-words">
      <ReactMarkdown
        components={{
          h1: (props) => <h1 className="text-lg font-bold mt-3 mb-1.5" {...props} />,
          h2: (props) => <h2 className="text-base font-bold mt-3 mb-1" {...props} />,
          h3: (props) => <h3 className="text-sm font-bold mt-2.5 mb-1" {...props} />,
          p: (props) => <p className="mb-2 last:mb-0" {...props} />,
          ul: (props) => <ul className="list-disc pl-5 space-y-1 mb-2" {...props} />,
          ol: (props) => <ol className="list-decimal pl-5 space-y-1 mb-2" {...props} />,
          strong: (props) => <strong className="font-semibold text-foreground" {...props} />,
          code: ({ className, children, ...props }) => {
            const isBlock = /language-/.test(className || "")
            return isBlock ? (
              <pre className="p-3 rounded-xl bg-secondary border border-border overflow-x-auto text-xs font-mono my-2">
                <code className={className} {...props}>
                  {children}
                </code>
              </pre>
            ) : (
              <code className="px-1.5 py-0.5 rounded bg-secondary border border-border font-mono text-xs" {...props}>
                {children}
              </code>
            )
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

export default function ChatPage() {
  const { experienceLevel } = useAuth()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [geminiStatus, setGeminiStatus] = useState<{ configured: boolean; model: string } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const idCounterRef = useRef(0)

  useEffect(() => {
    getAIStatusAction().then(setGeminiStatus).catch(() => {})
    queueMicrotask(() => {
      const saved = sessionStorage.getItem("synapse2_chat_history")
      if (saved) {
        try {
          const parsed = JSON.parse(saved).map((m: Message) => ({ ...m, ts: new Date(m.ts) }))
          if (parsed.length > 0) {
            setMessages(parsed)
            return
          }
        } catch {
          // ignore invalid storage
        }
      }
      setMessages([
        {
          id: "welcome",
          role: "ai",
          content:
            "**Welcome to SYNAPSE 2.0 Intelligence**\n\nI am powered by the centralized Gemini AI service. Ask about cryptocurrency market structure, portfolio risk management, Chronos quantile interpretation, or macro strategy.",
          ts: new Date(),
        },
      ])
    })
  }, [])

  useEffect(() => {
    if (messages.length > 0) {
      sessionStorage.setItem("synapse2_chat_history", JSON.stringify(messages))
    }
  }, [messages])

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return
    idCounterRef.current += 1
    const uid = `${messages.length}_${idCounterRef.current}`
    const userMsg: Message = { id: `u_${uid}`, role: "user", content: text, ts: new Date() }
    setMessages((prev) => [...prev, userMsg])
    setInput("")
    setLoading(true)

    const history = messages.slice(-10).map((m) => ({ role: m.role, content: m.content }))
    const reply = await getChatResponseAction(text, history, experienceLevel)

    setMessages((prev) => [
      ...prev,
      {
        id: `a_${uid}`,
        role: "ai",
        content: reply.text,
        ts: new Date(),
        error: Boolean(reply.error),
      },
    ])
    setLoading(false)
    setTimeout(() => inputRef.current?.focus(), 80)
  }

  return (
    <div className="flex flex-col h-[calc(100vh-11rem)] md:h-[calc(100vh-8.5rem)] max-h-[820px]">
      <div className="surface-card flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-sm">SYNAPSE AI Analyst</h2>
                <span className="text-[11px] font-data px-2 py-0.5 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-400">
                  {formatExperienceLabel(experienceLevel)}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground font-mono">
                {geminiStatus
                  ? geminiStatus.configured
                    ? `Gemini · ${geminiStatus.model}`
                    : "Gemini API key not configured"
                  : "Gemini Service"}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              const reset = [messages[0]]
              setMessages(reset)
              sessionStorage.setItem("synapse2_chat_history", JSON.stringify(reset))
            }}
            className="p-2 rounded-full text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
            title="Clear conversation"
            aria-label="Clear conversation"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 md:px-6 py-5 space-y-4">
          {messages.map((msg, idx) => (
            <div key={msg.id} className={cn("flex gap-3", msg.role === "user" && "flex-row-reverse")}>
              <div
                className={cn(
                  "h-8 w-8 rounded-full flex items-center justify-center shrink-0 border",
                  msg.role === "ai"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-secondary text-foreground border-border"
                )}
              >
                {msg.role === "ai" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
              </div>

              <div className={cn("max-w-[82%] flex flex-col space-y-1", msg.role === "user" ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "px-4 py-3 rounded-2xl text-sm",
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-tr-sm"
                      : msg.error
                      ? "bg-rose-500/10 border border-rose-500/30 text-rose-500 rounded-tl-sm"
                      : cn(
                          "ai-output-card text-foreground rounded-tl-sm",
                          idx === messages.length - 1 && "ai-output-focus"
                        )
                  )}
                >
                  {msg.role === "ai" ? <MarkdownBody content={msg.content} /> : <span>{msg.content}</span>}
                </div>
                <span className="text-[10px] font-mono text-muted-foreground px-1">
                  {msg.ts.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-3">
              <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4" />
              </div>
              <div className="bg-secondary/75 border border-border px-4 py-3 rounded-2xl rounded-tl-sm flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Generating analysis via Gemini…
              </div>
            </div>
          )}

          {messages.length === 1 && (
            <div className="pt-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                Suggested Prompts
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => sendMessage(s)}
                    className="text-left text-xs px-3.5 py-2.5 rounded-xl border border-border bg-secondary/40 hover:bg-secondary transition-colors flex items-center gap-2"
                  >
                    <Zap className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span>{s}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={scrollRef} />
        </div>

        {/* Input */}
        <div className="p-4 border-t border-border">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage(input)
            }}
            className="flex gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about market regimes, Chronos forecasts, or portfolio risk…"
              disabled={loading}
              className="flex-1 h-11 px-4 rounded-full bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              data-loading={loading}
              className="btn-gemini-glow h-11 w-11 shrink-0 disabled:opacity-40"
              aria-label="Send message"
            >
              <span className="btn-gemini-glow-inner px-0 justify-center">
                <Send className="h-4 w-4" />
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
