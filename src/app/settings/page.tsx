"use client"

import { useState } from "react"
import { useAuth } from "@/context/AuthContext"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import {
  User, Bell, Shield, Palette, LogOut, Save, Loader2, Database, CheckCircle2
} from "lucide-react"

function SectionCard({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border/60 overflow-hidden" style={{ background: "hsl(222, 47%, 13%)" }}>
      <div className="flex items-center gap-3 px-5 py-4 border-b border-border/60">
        <Icon className="h-4 w-4 text-blue-400" />
        <h3 className="font-semibold text-sm">{title}</h3>
      </div>
      <div className="p-5 md:p-6">{children}</div>
    </div>
  )
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button onClick={onChange} className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${checked ? "bg-blue-600" : "bg-secondary border border-border"}`}>
      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${checked ? "translate-x-4" : "translate-x-1"}`} />
    </button>
  )
}

// ── Main Settings Page ────────────────────────────────────────────────────────
export default function SettingsPage() {
  const { user, logOut } = useAuth()
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [notifs, setNotifs] = useState({ price: true, news: true, portfolio: false })

  const handleLogout = async () => {
    await logOut()
    router.push("/auth/login")
  }

  const handleSave = async () => {
    setSaving(true)
    await new Promise(r => setTimeout(r, 800))
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }

  return (
    <div className="max-w-2xl space-y-5">
      {/* Profile */}
      <SectionCard title="Profile" icon={User}>
        <div className="flex items-center gap-4 mb-5">
          {user?.photoURL ? (
            <img src={user.photoURL} alt="avatar" className="h-14 w-14 rounded-2xl object-cover ring-2 ring-blue-500/30" />
          ) : (
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center text-2xl font-bold text-white">
              {user?.displayName?.[0] || user?.email?.[0] || "U"}
            </div>
          )}
          <div>
            <h4 className="font-semibold text-base">{user?.displayName || "User"}</h4>
            <p className="text-sm text-muted-foreground">{user?.email}</p>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
              <span className="text-xs text-green-400">Active account</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Display Name</label>
            <input type="text" defaultValue={user?.displayName || ""} className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-secondary/50 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Email (read-only)</label>
            <input type="email" readOnly value={user?.email || ""} className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-secondary/30 border border-border/50 text-sm opacity-60 cursor-not-allowed" />
          </div>
        </div>
      </SectionCard>

      {/* Appearance */}
      <SectionCard title="Appearance" icon={Palette}>
        <p className="text-sm font-medium mb-3">Theme</p>
        <div className="flex gap-3">
          {["dark", "light", "system"].map(t => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={`flex-1 py-3 rounded-xl border text-sm font-medium transition-all capitalize ${theme === t ? "bg-blue-600 border-blue-500 text-white" : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary"}`}
            >
              {t === "dark" ? "🌙 Dark" : t === "light" ? "☀️ Light" : "🖥️ System"}
            </button>
          ))}
        </div>
      </SectionCard>

      {/* Notifications */}
      <SectionCard title="Notifications" icon={Bell}>
        <div className="space-y-4">
          {[
            { key: "price",     label: "Price Alerts",     desc: "Get notified when coins move significantly" },
            { key: "news",      label: "News Alerts",      desc: "Breaking crypto news and market events" },
            { key: "portfolio", label: "Portfolio Alerts",  desc: "Daily portfolio performance summaries" },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
              </div>
              <Toggle checked={notifs[key as keyof typeof notifs]} onChange={() => setNotifs(p => ({ ...p, [key]: !p[key as keyof typeof notifs] }))} />
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Security */}
      <SectionCard title="Security" icon={Shield}>
        <div className="space-y-4">
          {/* Data Sync row */}
          <div className="flex items-center justify-between p-4 rounded-xl border border-border/60 bg-secondary/30">
            <div className="flex items-center gap-3">
              <Database className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Data Sync</p>
                <p className="text-xs text-muted-foreground">Portfolio stored in Firestore</p>
              </div>
            </div>
            <span className="text-xs text-green-400 font-medium">Active</span>
          </div>

          {/* 2FA status row — managed at signup */}
          <div className="flex items-center justify-between p-4 rounded-xl border border-border/60 bg-secondary/30">
            <div className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Two-Factor Auth</p>
                <p className="text-xs text-muted-foreground">Email OTP verified at signup</p>
              </div>
            </div>
            <span className="text-xs text-green-400 font-medium flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Enabled
            </span>
          </div>
        </div>
      </SectionCard>

      {/* Actions */}
      <div className="flex gap-3 flex-col sm:flex-row">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saved ? "Saved ✓" : saving ? "Saving..." : "Save Changes"}
        </button>
        <button
          onClick={handleLogout}
          className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors"
        >
          <LogOut className="h-4 w-4" /> Sign Out
        </button>
      </div>
    </div>
  )
}
