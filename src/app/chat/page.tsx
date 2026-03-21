"use client"

import { useState, useRef, useEffect } from "react"
import { Send, Bot, User, Zap, Loader2, Trash2, Cpu, Lightbulb, AlertCircle, Target, Sparkles, CircuitBoard } from "lucide-react"
import { getChatResponseAction, type ChatResponseResult } from "@/app/actions"
import ReactMarkdown from "react-markdown"

type Message = {
  id: string
  role: "user" | "ai"
  content: string
  ts: Date
  source?: "gemini" | "ollama"
}

const STARTERS = [
  "What's the current outlook for Bitcoin?",
  "Explain what DeFi is in simple terms",
  "Should I hold ETH long-term?",
  "What are the top altcoin opportunities right now?",
]

function SourceBadge({ source }: { source?: "gemini" | "ollama" }) {
  if (!source) return null
  if (source === "gemini") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400">
        <Sparkles className="h-2.5 w-2.5" /> Gemini
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400">
      <CircuitBoard className="h-2.5 w-2.5" /> Local LLM
    </span>
  )
}

function RawResponse({ content }: { content: string }) {
  return (
    <div className="text-sm leading-relaxed space-y-3 break-words">
      <ReactMarkdown
        components={{
          h1: ({node, ...props}: any) => <h1 className="text-xl font-bold mt-4 mb-2 text-foreground" {...props} />,
          h2: ({node, ...props}: any) => <h2 className="text-lg font-bold mt-4 mb-2 text-foreground" {...props} />,
          h3: ({node, ...props}: any) => <h3 className="text-md font-bold mt-3 mb-1 text-foreground" {...props} />,
          p: ({node, ...props}: any) => <p className="mb-2 last:mb-0" {...props} />,
          ul: ({node, ...props}: any) => <ul className="list-disc pl-5 space-y-1 mb-2 marker:text-blue-500" {...props} />,
          ol: ({node, ...props}: any) => <ol className="list-decimal pl-5 space-y-1 mb-2" {...props} />,
          li: ({node, ...props}: any) => <li className="text-foreground/90" {...props} />,
          strong: ({node, ...props}: any) => <strong className="font-semibold text-foreground" {...props} />,
          code: ({node, inline, className, children, ...props}: any) => {
            const match = /language-(\w+)/.exec(className || '')
            return !inline ? (
              <div className="rounded-lg overflow-hidden border border-border/50 my-3 bg-secondary shadow-sm">
                <div className="bg-muted px-3 py-1 text-[10px] text-muted-foreground border-b border-border/50 uppercase tracking-widest">
                  {match?.[1] || 'code'}
                </div>
                <pre className="p-3 overflow-x-auto text-[13px] font-mono text-foreground/80">
                  <code className={className} {...props}>
                    {children}
                  </code>
                </pre>
              </div>
            ) : (
              <code className="bg-blue-500/10 text-blue-600 dark:text-blue-300 rounded px-1.5 py-0.5 font-mono text-[13px] border border-blue-500/20" {...props}>
                {children}
              </code>
            )
          }
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [loadingSource, setLoadingSource] = useState<"gemini" | "ollama" | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const saved = sessionStorage.getItem("chatHistory")
    if (saved) {
      try {
        const parsed = JSON.parse(saved).map((m: any) => ({ ...m, ts: new Date(m.ts) }))
        setMessages(parsed)
        return
      } catch (e) {}
    }
    setMessages([
      {
        id: "0",
        role: "ai",
        content: "**Welcome to SYNAPSE AI**\n\nI'm your intelligent crypto assistant. I provide structured, data-driven analysis with clear insights and actionable suggestions. Powered by Gemini — if Gemini is unavailable, I seamlessly switch to a local LLM.\n\n• Ask about specific coins, market trends, or strategies\n• Request a portfolio review or DeFi explanation",
        ts: new Date(),
        source: "gemini",
      },
    ])
  }, [])

  useEffect(() => {
    if (messages.length > 0) {
      sessionStorage.setItem("chatHistory", JSON.stringify(messages))
    }
  }, [messages])

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return
    const userMsg: Message = { id: Date.now().toString(), role: "user", content: text, ts: new Date() }
    setMessages((prev) => [...prev, userMsg])
    setInput("")
    setLoading(true)
    setLoadingSource("gemini") // Optimistically show Gemini first

    const history = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }))

    const reply = await getChatResponseAction(text, history)

    setMessages((prev) => [
      ...prev,
      { id: (Date.now() + 1).toString(), role: "ai", content: reply.text, ts: new Date(), source: reply.source },
    ])
    setLoading(false)
    setLoadingSource(null)
    setTimeout(() => inputRef.current?.focus(), 100)
  }

  const formatTime = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

  return (
    <div className="flex flex-col h-[calc(100vh-9rem)] max-h-[820px]">
      <div className="flex-1 flex flex-col rounded-2xl border border-border/60 overflow-hidden bg-card">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/60">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center">
              <Cpu className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-sm">SYNAPSE AI</h3>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                Gemini · Local LLM Fallback · Data-Driven
              </div>
            </div>
          </div>
          <button
            onClick={() => setMessages((prev) => [prev[0]])}
            className="p-2 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
            title="Clear chat"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
              <div
                className={`flex-shrink-0 h-8 w-8 rounded-xl flex items-center justify-center text-xs font-bold ${
                  msg.role === "ai"
                    ? "bg-gradient-to-br from-blue-600 to-purple-600 text-white"
                    : "bg-blue-600/30 border border-blue-500/50 text-blue-300"
                }`}
              >
                {msg.role === "ai" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
              </div>

              <div className={`max-w-[82%] space-y-1 ${msg.role === "user" ? "items-end" : "items-start"} flex flex-col`}>
                <div
                  className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white rounded-tr-sm"
                      : "bg-secondary/80 text-foreground rounded-tl-sm border border-border/40"
                  }`}
                >
                  {msg.role === "ai" ? (
                    <RawResponse content={msg.content} />
                  ) : (
                    <span>{msg.content}</span>
                  )}
                </div>
                <div className="flex items-center gap-2 px-1">
                  <span className="text-[10px] text-muted-foreground">{formatTime(msg.ts)}</span>
                  {msg.role === "ai" && <SourceBadge source={msg.source} />}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-3">
              <div className="flex-shrink-0 h-8 w-8 rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center">
                <Bot className="h-4 w-4 text-white" />
              </div>
              <div className="bg-secondary/80 border border-border/40 px-4 py-3 rounded-2xl rounded-tl-sm">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 text-blue-400 animate-spin" />
                  <span className="text-xs text-muted-foreground">
                    {loadingSource === "gemini" ? "Thinking via Gemini..." : "Switching to local LLM..."}
                  </span>
                  <div className="flex gap-0.5">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-1 w-1 rounded-full bg-blue-400 animate-bounce"
                        style={{ animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                  </div>
                </div>
                {loadingSource && (
                  <div className="mt-1.5">
                    <SourceBadge source={loadingSource} />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Starters */}
          {messages.length === 1 && (
            <div className="mt-4">
              <p className="text-xs text-muted-foreground mb-3 font-medium">Quick questions:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => sendMessage(s)}
                    className="text-left text-xs px-3 py-2.5 rounded-xl border border-border/60 text-muted-foreground hover:text-foreground hover:border-blue-500/40 hover:bg-blue-600/5 transition-all"
                  >
                    <Zap className="h-3 w-3 inline mr-1.5 text-blue-400" />
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={scrollRef} />
        </div>

        {/* Input */}
        <div className="px-4 pb-4 pt-2 border-t border-border/60">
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
              placeholder="Ask about crypto markets, strategies, or analysis..."
              disabled={loading}
              className="flex-1 px-4 py-3 rounded-xl bg-secondary/50 border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="p-3 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
