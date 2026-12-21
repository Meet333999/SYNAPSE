import { NextRequest, NextResponse } from "next/server"
import * as crypto from "crypto"
import nodemailer from "nodemailer"

export const OTP_COOKIE_NAME = "synapse_otp_challenge"
const RESEND_COOLDOWN_MS = 60_000
const OTP_TTL_MS = 5 * 60_000

export interface OtpChallengePayload {
  uid: string
  otpHash: string
  exp: number
  issuedAt: number
  attempts: number
}

function getSigningSecret(): string {
  const explicit = (process.env.OTP_SIGNING_SECRET || "").trim()
  if (explicit) return explicit
  // Deterministic per-deployment fallback when OTP_SIGNING_SECRET is not set separately
  const fallback = `${process.env.EMAIL_PASS || ""}:${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || ""}`
  return crypto.createHash("sha256").update(fallback || "synapse-otp-dev-secret").digest("hex")
}

export function hashOtpValue(otp: string, uid: string): string {
  return crypto.createHmac("sha256", `${getSigningSecret()}:${uid}`).update(otp).digest("hex")
}

export function signChallengeCookie(payload: OtpChallengePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url")
  const sig = crypto.createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url")
  return `${encoded}.${sig}`
}

export function verifyChallengeCookie(token: string | undefined): OtpChallengePayload | null {
  if (!token || !token.includes(".")) return null
  const [encoded, sig] = token.split(".", 2)
  if (!encoded || !sig) return null

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url")

  const sigBuf = Buffer.from(sig)
  const expBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null
  }

  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as OtpChallengePayload
  } catch {
    return null
  }
}

function generateOTP(): string {
  const bytes = crypto.randomBytes(4)
  const num = (bytes.readUInt32BE(0) % 900000) + 100000
  return String(num)
}

function getTransporter() {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: {
      user: process.env.EMAIL_USER!,
      pass: process.env.EMAIL_PASS!,
    },
  })
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { uid?: string; email?: string }
    const { uid, email } = body

    if (!uid || !email) {
      return NextResponse.json({ error: "Missing uid or email" }, { status: 400 })
    }
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      return NextResponse.json({ error: "Email service not configured on server." }, { status: 503 })
    }

    // Serverless-safe cooldown check via signed HTTP-only cookie
    const existing = verifyChallengeCookie(req.cookies.get(OTP_COOKIE_NAME)?.value)
    if (existing && existing.uid === uid && Date.now() - existing.issuedAt < RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - existing.issuedAt)) / 1000)
      return NextResponse.json(
        { error: `Please wait ${wait}s before requesting a new OTP.` },
        { status: 429 }
      )
    }

    const otp = generateOTP()
    const now = Date.now()
    const challengeToken = signChallengeCookie({
      uid,
      otpHash: hashOtpValue(otp, uid),
      exp: now + OTP_TTL_MS,
      issuedAt: now,
      attempts: 0,
    })

    const transporter = getTransporter()
    await transporter.sendMail({
      from: `"SYNAPSE Security" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "SYNAPSE — Your 2FA Verification Code",
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;background:#0f1728;color:#e2e8f0;border-radius:16px;overflow:hidden;">
          <div style="background:#0a0a0b;padding:28px 36px;text-align:center;border-bottom:1px solid #1e293b;">
            <span style="font-size:22px;font-weight:800;color:white;letter-spacing:-0.02em;">SYNAPSE 2.0</span>
            <p style="color:#94a3b8;margin:4px 0 0;font-size:13px;">Crypto Intelligence Platform</p>
          </div>
          <div style="padding:36px;">
            <h2 style="margin:0 0 8px;font-size:19px;font-weight:700;color:#f1f5f9;">Your Verification Code</h2>
            <p style="color:#94a3b8;margin:0 0 28px;font-size:14px;">Enter this code to verify your email address.</p>
            <div style="background:#1e293b;border:1px solid #334155;border-radius:12px;padding:22px;text-align:center;margin-bottom:22px;">
              <span style="font-size:38px;font-weight:800;letter-spacing:10px;color:#38bdf8;font-family:monospace;">${otp}</span>
            </div>
            <p style="color:#64748b;font-size:12px;margin:0;text-align:center;">
              This code expires in <strong style="color:#94a3b8;">5 minutes</strong>.<br/>
              If you did not request this, please ignore this email.
            </p>
          </div>
        </div>
      `,
    })

    const res = NextResponse.json({ success: true, message: `OTP sent to ${email}` })
    res.cookies.set(OTP_COOKIE_NAME, challengeToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: Math.ceil(OTP_TTL_MS / 1000),
    })
    return res
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error("send-otp error:", msg)
    return NextResponse.json({ error: "Failed to send OTP: " + msg }, { status: 500 })
  }
}
