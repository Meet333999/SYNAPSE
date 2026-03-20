"use client"

import { useState, useRef, useEffect } from "react"
import { Send, Bot, User, Zap, Loader2, Trash2, Cpu, Lightbulb, AlertCircle, Target } from "lucide-react"
import { getChatResponseAction, type ChatResponseResult } from "@/app/actions"

type Message = {
  id: string
  role: "user" | "ai"
  content: string | ChatResponseResult
  ts: Date
}

const STARTERS = [
  "What's the current outlook for Bitcoin?",
  "Explain what DeFi is in simple terms",
  "Should I hold ETH long-term?",
  "What are the top altcoin opportunities right now?",
]

function isStructured(content: string | ChatResponseResult): content is ChatResponseResult {
  return typeof content === "object" && content !== null && "title" in content
}

function StructuredResponse({ data }: { data: ChatResponseResult }) {
  return (
    <div className="space-y-3">
      {/* Title */}
      <div className="flex items-center gap-2">
        <div className="h-1 w-1 rounded-full bg-blue-400" />
        <h4 className="text-sm font-bold text-foreground">{data.title}</h4>
      </div>

      {/* Key Insights */}
      {data.key_insights?.length > 0 && (
        <div className="rounded-xl bg-blue-600/8 border border-blue-500/20 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 mb-2">
            <Lightbulb className="h-3 w-3" />
            Key Insights
          </div>
          {data.key_insights.map((insight, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-foreground/90">
              <span className="text-blue-400 mt-0.5 flex-shrink-0">•</span>
              <span>{insight}</span>
            </div>
          ))}
        </div>
      )}

      {/* Explanation */}
      {data.explanation && (
        <div className="rounded-xl bg-secondary/40 border border-border/30 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1.5">
            <AlertCircle className="h-3 w-3" />
            Analysis
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{data.explanation}</p>
        </div>
      )}

      {/* Suggestions */}
      {data.suggestions?.length > 0 && (
        <div className="rounded-xl bg-green-600/8 border border-green-500/20 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-green-400 mb-2">
            <Target className="h-3 w-3" />
            Suggestions
          </div>
          {data.suggestions.map((s, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-foreground/90">
              <span className="text-green-400 font-bold flex-shrink-0">{i + 1}.</span>
              <span>{s}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function RawResponse({ content }: { content: string }) {
  const html = content
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/•/g, '<span class="text-blue-400">•</span>')
    .split("\n")
    .join("<br/>")
  return <div dangerouslySetInnerHTML={{ __html: html }} className="text-sm leading-relaxed" />
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "0",
      role: "ai",
      content: {
        title: "Welcome to SYNAPSE AI",
        key_insights: [
          "Real-time market analysis powered by Gemini",
          "Professional crypto analyst perspective",
          "Data-backed insights, not speculation",
        ],
        explanation:
          "I'm SYNAPSE AI, your intelligent crypto assistant. I provide structured, data-driven analysis with clear insights and actionable suggestions. Every response is formatted for clarity.",
        suggestions: [
          "Ask about specific coins, market trends, or strategies",
          "Request a portfolio review or DeFi explanation",
        ],
      },
      ts: new Date(),
    },
  ])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  const sendMessage = async (text: string) => {
    if (!text.trim() || loading) return
    const userMsg: Message = { id: Date.now().toString(), role: "user", content: text, ts: new Date() }
    setMessages((prev) => [...prev, userMsg])
    setInput("")
    setLoading(true)

    const history = messages.slice(-10).map((m) => ({
      role: m.role,
      content: typeof m.content === "string" ? m.content : m.content.title,
    }))

    const reply = await getChatResponseAction(text, history)
    setMessages((prev) => [
      ...prev,
      { id: (Date.now() + 1).toString(), role: "ai", content: reply, ts: new Date() },
    ])
    setLoading(false)
    setTimeout(() => inputRef.current?.focus(), 100)
  }

  const formatTime = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

  return (
    <div className="flex flex-col h-[calc(100vh-9rem)] max-h-[820px]">
      <div className="flex-1 flex flex-col rounded-2xl border border-border/60 overflow-hidden" style={{ background: "hsl(222, 47%, 13%)" }}>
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
                Structured • Professional • Data-Driven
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
                    isStructured(msg.content) ? (
                      <StructuredResponse data={msg.content} />
                    ) : (
                      <RawResponse content={msg.content as string} />
                    )
                  ) : (
                    <span>{msg.content as string}</span>
                  )}
                </div>
                <span className="text-[10px] text-muted-foreground px-1">{formatTime(msg.ts)}</span>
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
                  <span className="text-xs text-muted-foreground">Analyzing...</span>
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
