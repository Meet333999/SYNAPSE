"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, Zap, AlertCircle, Check, Mail, ShieldCheck, Loader2 } from "lucide-react"
import { doc, serverTimestamp, setDoc } from "firebase/firestore"
import { db } from "@/lib/firebase"
import { useAuth } from "@/context/AuthContext"
import {
  DEFAULT_EXPERIENCE_LEVEL,
  EXPERIENCE_LEVEL_OPTIONS,
  type UserExperienceLevel,
} from "@/lib/experience"
import { cn } from "@/lib/utils"

function OTPStep({
  email,
  uid,
  onSuccess,
}: {
  email: string
  uid: string
  onSuccess: () => void
}) {
  const [otp, setOtp] = useState("")
  const [error, setError] = useState("")
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)

  const verify = async () => {
    if (otp.length !== 6) {
      setError("Enter the 6-digit verification code.")
      return
    }
    setError("")
    setVerifying(true)
    try {
      const res = await fetch("/api/2fa/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, otp }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Verification failed.")
        setVerifying(false)
        return
      }
      onSuccess()
    } catch {
      setError("Network error. Please try again.")
      setVerifying(false)
    }
  }

  const resend = async () => {
    setResending(true)
    setError("")
    try {
      const res = await fetch("/api/2fa/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, email }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Failed to resend code.")
        setResending(false)
        return
      }
      setResendCooldown(60)
      const timer = setInterval(() => {
        setResendCooldown((n) => {
          if (n <= 1) {
            clearInterval(timer)
            return 0
          }
          return n - 1
        })
      }, 1000)
    } catch {
      setError("Failed to resend code.")
    }
    setResending(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 items-center justify-center text-emerald-500">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold">Verify your email</h1>
          <p className="text-xs text-muted-foreground">
            We sent a 6-digit OTP to <span className="font-semibold text-foreground">{email}</span>
          </p>
        </div>

        <div className="surface-card p-7 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 text-xs text-rose-500">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">6-Digit Code</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, ""))
                setError("")
              }}
              placeholder="000000"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && verify()}
              className="w-full py-3.5 px-4 rounded-xl bg-secondary border border-border text-center text-2xl font-mono tracking-[0.45em] focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <p className="text-[11px] text-muted-foreground text-center">Expires in 5 minutes</p>
          </div>

          <button
            onClick={verify}
            disabled={verifying || otp.length !== 6}
            className="btn-ink w-full h-11 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {verifying ? "Verifying…" : "Verify & Continue"}
          </button>

          <div className="text-center text-xs">
            <button
              onClick={resend}
              disabled={resending || resendCooldown > 0}
              className="font-semibold text-foreground hover:underline disabled:opacity-50"
            >
              {resending ? "Sending…" : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function RegisterPage() {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [experienceLevel, setExperienceLevel] = useState<UserExperienceLevel>(DEFAULT_EXPERIENCE_LEVEL)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState("")
  const [step, setStep] = useState<"form" | "otp">("form")
  const [uid, setUid] = useState("")
  const [sendingOtp, setSendingOtp] = useState(false)

  const { signUp, signInWithGoogle, setVerified, user: authUser, isVerified } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (authUser && !isVerified) {
      setUid(authUser.uid)
      setStep("otp")
      if (authUser.email) setEmail(authUser.email)
    }
  }, [authUser, isVerified])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (password !== confirm) {
      setError("Passwords do not match.")
      return
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.")
      return
    }
    setLoading(true)
    try {
      const user = await signUp(email, password, name, experienceLevel)
      setUid(user.uid)
      setSendingOtp(true)
      const res = await fetch("/api/2fa/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid: user.uid, email }),
      })
      setSendingOtp(false)
      if (!res.ok) {
        setVerified(true)
        router.push("/")
        return
      }
      setStep("otp")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create account."
      setError(msg.replace("Firebase: ", ""))
    } finally {
      setLoading(false)
    }
  }

  const handleGoogle = async () => {
    setError("")
    setGoogleLoading(true)
    try {
      await signInWithGoogle(experienceLevel)
      router.push("/")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Google sign-in failed."
      setError(msg.replace("Firebase: ", ""))
    } finally {
      setGoogleLoading(false)
    }
  }

  if (step === "otp") {
    return (
      <OTPStep
        email={email}
        uid={uid}
        onSuccess={async () => {
          try {
            await setDoc(
              doc(db, "users", uid),
              { twoFaEnabled: true, twoFaEnabledAt: serverTimestamp() },
              { merge: true }
            )
          } catch {
            // Non-fatal if profile doc update is queued offline
          }
          setVerified(true)
          router.push("/")
        }}
      />
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/landing" className="inline-flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
              <Zap className="h-4 w-4" />
            </div>
            <span className="text-xl font-bold tracking-tight">SYNAPSE 2.0</span>
          </Link>
          <h1 className="text-2xl font-bold">Create account</h1>
          <p className="text-xs text-muted-foreground">Start forecasting and tracking your portfolio</p>
        </div>

        <div className="surface-card p-7 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 text-xs text-rose-500">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={handleGoogle}
            disabled={googleLoading}
            className="w-full h-11 rounded-full border border-border bg-secondary/50 hover:bg-secondary flex items-center justify-center gap-2.5 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            {googleLoading ? "Signing up…" : "Continue with Google"}
          </button>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full h-10 px-3.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 px-3.5 pr-10 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Confirm Password</label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 px-3.5 pr-10 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
                {confirm && password === confirm && (
                  <Check className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-500" />
                )}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted-foreground">
                  AI Response Level
                </label>
                <span className="text-[11px] font-data text-muted-foreground">
                  Default: Intermediate
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {EXPERIENCE_LEVEL_OPTIONS.map((opt) => {
                  const active = experienceLevel === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setExperienceLevel(opt.value)}
                      className={cn(
                        "px-2.5 py-2 rounded-xl border text-center transition-all",
                        active
                          ? "bg-primary text-primary-foreground border-primary shadow-xs"
                          : "bg-secondary/60 border-border text-muted-foreground hover:text-foreground hover:bg-secondary"
                      )}
                    >
                      <span className="block text-xs font-semibold">{opt.label}</span>
                    </button>
                  )
                })}
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {EXPERIENCE_LEVEL_OPTIONS.find((o) => o.value === experienceLevel)?.description}
              </p>
            </div>

            <div className="surface-inset p-3 flex items-center gap-2 text-xs text-muted-foreground">
              <Mail className="h-4 w-4 shrink-0" />
              <span>An email OTP verification code will be sent after signup.</span>
            </div>

            <button
              type="submit"
              disabled={loading || sendingOtp}
              className="btn-ink w-full h-11 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {(loading || sendingOtp) && <Loader2 className="h-4 w-4 animate-spin" />}
              {sendingOtp ? "Sending OTP…" : loading ? "Creating account…" : "Create Account"}
            </button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            Already have an account?{" "}
            <Link href="/auth/login" className="font-semibold text-foreground hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
