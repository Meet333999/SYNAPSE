"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth } from "@/context/AuthContext"
import { Eye, EyeOff, Zap, AlertCircle, Check, Mail, ShieldCheck, Loader2 } from "lucide-react"

// ── OTP Verification Step ─────────────────────────────────────────────────────
function OTPStep({
  email, uid, onSuccess
}: { email: string; uid: string; onSuccess: () => void }) {
  const [otp, setOtp] = useState("")
  const [error, setError] = useState("")
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)

  const verify = async () => {
    if (otp.length !== 6) { setError("Enter the 6-digit code."); return }
    setError("")
    setVerifying(true)
    try {
      const res  = await fetch("/api/2fa/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, otp }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); setVerifying(false); return }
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
      const res  = await fetch("/api/2fa/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, email }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); setResending(false); return }
      // Start 60s cooldown
      setResendCooldown(60)
      const timer = setInterval(() =>
        setResendCooldown(n => { if (n <= 1) { clearInterval(timer); return 0 } return n - 1 }), 1000)
    } catch {
      setError("Failed to resend. Try again.")
    }
    setResending(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden" style={{ background: "hsl(222, 47%, 8%)" }}>
      {/* Background glows */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-20 right-20 w-72 h-72 bg-blue-600/10 rounded-full blur-3xl" />
        <div className="absolute bottom-20 left-20 w-80 h-80 bg-purple-600/10 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-md px-4">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="p-2 rounded-xl bg-blue-600"><Zap className="h-6 w-6 text-white" /></div>
            <span className="text-2xl font-bold gradient-text">SYNAPSE</span>
          </div>
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-green-500/15 border border-green-500/30 mb-4">
            <ShieldCheck className="h-7 w-7 text-green-400" />
          </div>
          <h1 className="text-2xl font-bold">Verify your email</h1>
          <p className="text-muted-foreground text-sm mt-1">
            We sent a 6-digit code to <span className="text-foreground font-medium">{email}</span>
          </p>
        </div>

        <div className="glass rounded-2xl p-8 glow-primary space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
              <p className="text-sm text-red-400">{error}</p>
            </div>
          )}

          {/* OTP input */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">Verification Code</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={e => { setOtp(e.target.value.replace(/\D/g, "")); setError("") }}
              placeholder="000000"
              className="w-full px-4 py-4 rounded-xl bg-secondary/50 border border-border text-center text-3xl font-mono tracking-[0.5em] focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
              autoFocus
              onKeyDown={e => e.key === "Enter" && verify()}
            />
            <p className="text-xs text-muted-foreground text-center">⏱ Code expires in 5 minutes</p>
          </div>

          <button
            onClick={verify}
            disabled={verifying || otp.length !== 6}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {verifying ? <><Loader2 className="h-4 w-4 animate-spin" /> Verifying...</> : <><ShieldCheck className="h-4 w-4" /> Verify & Continue</>}
          </button>

          <div className="text-center">
            <p className="text-sm text-muted-foreground">Didn't receive it?</p>
            <button
              onClick={resend}
              disabled={resending || resendCooldown > 0}
              className="mt-1 text-sm text-blue-400 hover:text-blue-300 transition-colors disabled:opacity-50"
            >
              {resending ? "Sending..." : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Main Register Page ────────────────────────────────────────────────────────
export default function RegisterPage() {
  const [name,    setName]    = useState("")
  const [email,   setEmail]   = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error,   setError]   = useState("")

  // OTP step state
  const [step,    setStep]    = useState<"form" | "otp">("form")
  const [uid,     setUid]     = useState("")
  const [sendingOtp, setSendingOtp] = useState(false)

  const { signUp, signInWithGoogle, setVerified, user: authUser, isVerified } = useAuth()
  const router = useRouter()

  // Auto-resume OTP step on refresh/mount if logged in but unverified
  useEffect(() => {
    if (authUser && !isVerified) {
      setUid(authUser.uid)
      setStep("otp")
      if (authUser.email) setEmail(authUser.email)
    }
  }, [authUser, isVerified])

  const strength = password.length >= 8 ? (
    /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password) ? 3 :
    /[A-Z]/.test(password) || /[0-9]/.test(password) ? 2 : 1
  ) : password.length > 0 ? 0 : -1

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (password !== confirm) { setError("Passwords do not match."); return }
    if (password.length < 6)  { setError("Password must be at least 6 characters."); return }
    setLoading(true)
    try {
      // 1) Create Firebase account (returns User)
      const user = await signUp(email, password, name)
      const newUid = user.uid

      setUid(newUid)

      // 2) Send OTP
      setSendingOtp(true)
      const res = await fetch("/api/2fa/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid: newUid, email }),
      })
      const data = await res.json()
      setSendingOtp(false)

      if (!res.ok) {
        // OTP send failed — still allow user in (non-fatal)
        console.warn("OTP send failed:", data.error)
        router.push("/")
        return
      }

      setStep("otp")
    } catch (err: any) {
      setError(err.message?.replace("Firebase: ", "") || "Failed to create account.")
    } finally {
      setLoading(false)
    }
  }

  const handleGoogle = async () => {
    setError("")
    setGoogleLoading(true)
    try {
      await signInWithGoogle()
      router.push("/")
    } catch (err: any) {
      setError(err.message?.replace("Firebase: ", "") || "Google sign-in failed.")
    } finally {
      setGoogleLoading(false)
    }
  }

  // OTP verified → go to dashboard
  const handleOtpSuccess = () => {
    setVerified(true)
    router.push("/")
  }

  // ── OTP Step ──────────────────────────────────────────────────────────────
  if (step === "otp") {
    return <OTPStep email={email} uid={uid} onSuccess={handleOtpSuccess} />
  }

  // ── Registration Form ─────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden py-8" style={{ background: "hsl(222, 47%, 8%)" }}>
      <div className="absolute inset-0">
        <div className="absolute top-20 right-20 w-72 h-72 bg-purple-600/10 rounded-full blur-3xl floating" />
        <div className="absolute bottom-20 left-20 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl" />
        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)", backgroundSize: "60px 60px" }} />
      </div>

      <div className="relative z-10 w-full max-w-md px-4">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="p-2 rounded-xl bg-blue-600"><Zap className="h-6 w-6 text-white" /></div>
            <span className="text-2xl font-bold gradient-text">SYNAPSE</span>
          </div>
          <h1 className="text-3xl font-bold text-foreground">Create account</h1>
          <p className="text-muted-foreground mt-1">Start your crypto journey today</p>
        </div>

        <div className="glass rounded-2xl p-8 glow-primary">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
              <p className="text-sm text-red-400">{error}</p>
            </div>
          )}

          <button
            onClick={handleGoogle}
            disabled={googleLoading}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl border border-border bg-secondary/50 hover:bg-secondary transition-colors mb-6 text-sm font-medium disabled:opacity-50"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            {googleLoading ? "Signing up..." : "Continue with Google"}
          </button>

          <div className="relative mb-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs text-muted-foreground">
              <span className="px-2" style={{ background: "rgba(30,40,60,0.85)" }}>or create with email</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Full Name</label>
              <input type="text" required value={name} onChange={e => setName(e.target.value)} placeholder="John Doe"
                className="w-full px-4 py-3 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors text-sm" />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Email</label>
              <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors text-sm" />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Password</label>
              <div className="relative">
                <input type={showPassword ? "text" : "password"} required value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••"
                  className="w-full px-4 py-3 pr-12 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors text-sm" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {password.length > 0 && (
                <div className="space-y-1">
                  <div className="flex gap-1">
                    {[0, 1, 2].map(i => (
                      <div key={i} className={`h-1 flex-1 rounded-full transition-colors ${strength > i ? ["bg-red-500","bg-yellow-500","bg-green-500"][strength - 1] : "bg-secondary"}`} />
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">{["Weak","Fair","Strong","Very Strong"][strength + 1] ?? ""}</p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Confirm Password</label>
              <div className="relative">
                <input type="password" required value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="••••••••"
                  className="w-full px-4 py-3 pr-12 rounded-xl bg-secondary/50 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors text-sm" />
                {confirm && password === confirm && <Check className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-green-500" />}
              </div>
            </div>

            {/* 2FA note */}
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-500/8 border border-blue-500/20">
              <Mail className="h-4 w-4 text-blue-400 mt-0.5 flex-shrink-0" />
              <p className="text-xs text-blue-300">A verification code will be sent to your email after creating your account.</p>
            </div>

            <button
              type="submit"
              disabled={loading || sendingOtp}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loading || sendingOtp
                ? <><Loader2 className="h-4 w-4 animate-spin" />{sendingOtp ? "Sending code..." : "Creating account..."}</>
                : "Create Account"}
            </button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Already have an account?{" "}
            <Link href="/auth/login" className="text-primary font-medium hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
