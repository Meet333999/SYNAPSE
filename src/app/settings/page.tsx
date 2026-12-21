"use client"

import { useState, useEffect } from "react"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import { updateProfile } from "firebase/auth"
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore"
import {
  User,
  Bell,
  Shield,
  Palette,
  LogOut,
  Save,
  Loader2,
  Database,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import {
  DEFAULT_EXPERIENCE_LEVEL,
  EXPERIENCE_LEVEL_OPTIONS,
  normalizeExperienceLevel,
  type UserExperienceLevel,
} from "@/lib/experience"
import { db } from "@/lib/firebase"
import { cn } from "@/lib/utils"

function SectionCard({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: React.ElementType
  children: React.ReactNode
}) {
  return (
    <div className="surface-card overflow-hidden">
      <div className="flex items-center gap-2.5 px-5 py-4 border-b border-border">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <h3 className="font-semibold text-sm">{title}</h3>
      </div>
      <div className="p-5 md:p-6">{children}</div>
    </div>
  )
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={cn(
        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors border",
        checked ? "bg-primary border-primary" : "bg-secondary border-border"
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 transform rounded-full transition-transform",
          checked
            ? "translate-x-5 bg-primary-foreground"
            : "translate-x-1 bg-muted-foreground"
        )}
      />
    </button>
  )
}

export default function SettingsPage() {
  const { user, logOut, experienceLevel: ctxLevel } = useAuth()
  const { theme, setTheme } = useTheme()
  const router = useRouter()

  const [displayName, setDisplayName] = useState("")
  const [experienceLevel, setExperienceLevel] = useState<UserExperienceLevel>(
    ctxLevel || DEFAULT_EXPERIENCE_LEVEL
  )
  const [notifs, setNotifs] = useState({ priceAlerts: true, newsAlerts: true, portfolioAlerts: true })
  const [twoFaEnabled, setTwoFaEnabled] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    setDisplayName(user.displayName || "")

    getDoc(doc(db, "users", user.uid))
      .then((snap) => {
        if (!snap.exists()) return
        const data = snap.data()
        if (data?.settings) {
          setNotifs({
            priceAlerts: data.settings.priceAlerts ?? true,
            newsAlerts: data.settings.newsAlerts ?? true,
            portfolioAlerts: data.settings.portfolioAlerts ?? true,
          })
        }
        if (data?.experienceLevel) {
          setExperienceLevel(normalizeExperienceLevel(data.experienceLevel))
        }
        setTwoFaEnabled(data?.twoFaEnabled === true)
      })
      .catch(() => {})
  }, [user])

  const handleSave = async () => {
    if (!user) return
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      if (displayName.trim() && displayName.trim() !== user.displayName) {
        await updateProfile(user, { displayName: displayName.trim() })
      }
      await setDoc(
        doc(db, "users", user.uid),
        {
          displayName: displayName.trim() || user.displayName,
          experienceLevel,
          settings: {
            theme: theme || "dark",
            ...notifs,
          },
        },
        { merge: true }
      )
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to persist settings to Firestore.")
    } finally {
      setSaving(false)
    }
  }

  const handleDisable2FA = async () => {
    if (!user) return
    try {
      await setDoc(
        doc(db, "users", user.uid),
        { twoFaEnabled: false, twoFaDisabledAt: serverTimestamp() },
        { merge: true }
      )
      setTwoFaEnabled(false)
    } catch {
      setError("Failed to update 2FA status.")
    }
  }

  const handleLogout = async () => {
    await logOut()
    router.push("/auth/login")
  }

  return (
    <div className="max-w-2xl space-y-5">
      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-500 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <SectionCard title="Profile" icon={User}>
        <div className="flex items-center gap-4 mb-5">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt="avatar"
              className="h-14 w-14 rounded-full object-cover border border-border"
            />
          ) : (
            <div className="h-14 w-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xl font-bold">
              {user?.displayName?.[0] || user?.email?.[0]?.toUpperCase() || "U"}
            </div>
          )}
          <div>
            <h4 className="font-semibold text-base">{user?.displayName || "SYNAPSE Trader"}</h4>
            <p className="text-xs text-muted-foreground">{user?.email}</p>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-500 mt-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Verified Firebase Session
            </span>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 w-full h-10 px-3 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Email</label>
            <input
              type="email"
              readOnly
              value={user?.email || ""}
              className="mt-1.5 w-full h-10 px-3 rounded-xl bg-secondary/50 border border-border text-sm opacity-65 cursor-not-allowed"
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="AI Response Category" icon={Sparkles}>
        <p className="text-xs text-muted-foreground mb-3">
          Tailors every single Gemini analysis, chat answer, and forecast explanation to your experience level (sends one request per analysis)
        </p>
        <div className="grid sm:grid-cols-3 gap-3">
          {EXPERIENCE_LEVEL_OPTIONS.map((opt) => {
            const active = experienceLevel === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setExperienceLevel(opt.value)}
                className={cn(
                  "p-3.5 rounded-xl border text-left transition-all space-y-1",
                  active
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border bg-secondary/50 text-foreground hover:bg-secondary"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span
                    className={cn(
                      "text-[10px] font-data px-2 py-0.5 rounded-full",
                      active ? "bg-background/20 text-primary-foreground" : "bg-card text-muted-foreground"
                    )}
                  >
                    {opt.badge}
                  </span>
                </div>
                <p
                  className={cn(
                    "text-[11px] leading-relaxed",
                    active ? "text-primary-foreground/85" : "text-muted-foreground"
                  )}
                >
                  {opt.description}
                </p>
              </button>
            )
          })}
        </div>
      </SectionCard>

      <SectionCard title="Appearance" icon={Palette}>
        <p className="text-xs text-muted-foreground mb-3">
          Select color mode for the SYNAPSE 2.0 interface
        </p>
        <div className="grid grid-cols-3 gap-3">
          {["dark", "light", "system"].map((t) => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={cn(
                "py-2.5 rounded-xl border text-xs font-semibold capitalize transition-colors",
                theme === t
                  ? "bg-primary text-primary-foreground border-primary"
                  : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Notifications" icon={Bell}>
        <div className="space-y-4">
          {[
            {
              key: "priceAlerts",
              label: "Price Alerts",
              desc: "Notify on threshold crosses and rapid drawdowns",
            },
            {
              key: "newsAlerts",
              label: "Research Updates",
              desc: "Highlight new market briefings in workspace",
            },
            {
              key: "portfolioAlerts",
              label: "Concentration Warnings",
              desc: "Warn when a single asset exceeds 50% portfolio weight",
            },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
              <Toggle
                checked={notifs[key as keyof typeof notifs]}
                onChange={() =>
                  setNotifs((p) => ({ ...p, [key]: !p[key as keyof typeof notifs] }))
                }
              />
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Security & Persistence" icon={Shield}>
        <div className="space-y-3">
          <div className="surface-inset flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <Database className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Firestore Cloud Sync</p>
                <p className="text-xs text-muted-foreground">Portfolio, watchlist &amp; alerts</p>
              </div>
            </div>
            <span className="text-xs font-mono text-emerald-500 font-semibold">Connected</span>
          </div>

          <div className="surface-inset flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Email OTP 2FA</p>
                <p className="text-xs text-muted-foreground">
                  {twoFaEnabled === null
                    ? "Checking status…"
                    : twoFaEnabled
                    ? "Verified via Nodemailer email OTP"
                    : "Not enabled on this account"}
                </p>
              </div>
            </div>
            {twoFaEnabled ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-emerald-500 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Enabled
                </span>
                <button
                  onClick={handleDisable2FA}
                  className="text-[11px] px-2.5 py-1 rounded-full border border-border hover:bg-secondary"
                >
                  Disable
                </button>
              </div>
            ) : (
              <span className="text-xs font-mono text-muted-foreground">Standard Auth</span>
            )}
          </div>
        </div>
      </SectionCard>

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-ink flex-1 h-11 text-xs flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saved ? "Saved to Firestore ✓" : saving ? "Saving…" : "Save Changes"}
        </button>
        <button
          onClick={handleLogout}
          className="h-11 px-5 rounded-full border border-rose-500/30 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 flex items-center justify-center gap-2"
        >
          <LogOut className="h-4 w-4" /> Sign Out
        </button>
      </div>
    </div>
  )
}
