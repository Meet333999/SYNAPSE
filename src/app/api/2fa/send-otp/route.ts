import { NextRequest, NextResponse } from "next/server"
import * as crypto from "crypto"
import nodemailer from "nodemailer"

// ── In-memory OTP store (server-side, no Firestore needed) ───────────────────
// Key: uid → { hashedOtp, expiresAt, attempts }
const otpStore = new Map<string, { hashedOtp: string; expiresAt: number; attempts: number }>()
const sendTimes = new Map<string, number>()
const RESEND_COOLDOWN = 60_000  // 1 minute between resends
const OTP_TTL        = 5 * 60_000 // 5 minutes expiry

// Export so verify-otp can access the same map (same Next.js server process)
export { otpStore }

function generateOTP(): string {
  // Cryptographically secure 6-digit OTP
  const bytes = crypto.randomBytes(4)
  const num   = bytes.readUInt32BE(0) % 900000 + 100000
  return String(num)
}

function hashOTP(otp: string, uid: string): string {
  return crypto.createHmac("sha256", uid).update(otp).digest("hex")
}

function getTransporter() {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false, // STARTTLS
    auth: {
      user: process.env.EMAIL_USER!,
      pass: process.env.EMAIL_PASS!,
    },
    tls: { rejectUnauthorized: false },
  })
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { uid?: string; email?: string }
    const { uid, email } = body

    if (!uid || !email) {
      return NextResponse.json({ error: "Missing uid or email" }, { status: 400 })
    }
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      return NextResponse.json({ error: "Email service not configured on server." }, { status: 503 })
    }

    // Rate limit
    const last = sendTimes.get(uid)
    if (last && Date.now() - last < RESEND_COOLDOWN) {
      const wait = Math.ceil((RESEND_COOLDOWN - (Date.now() - last)) / 1000)
      return NextResponse.json({ error: `Please wait ${wait}s before requesting a new OTP.` }, { status: 429 })
    }

    // Generate & store OTP
    const otp       = generateOTP()
    const hashedOtp = hashOTP(otp, uid)
    otpStore.set(uid, { hashedOtp, expiresAt: Date.now() + OTP_TTL, attempts: 0 })
    sendTimes.set(uid, Date.now())

    // Send via SMTP
    const transporter = getTransporter()
    await transporter.sendMail({
      from:    `"SYNAPSE Security" <${process.env.EMAIL_USER}>`,
      to:      email,
      subject: "SYNAPSE — Your 2FA Verification Code",
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;background:#0f1728;color:#e2e8f0;border-radius:16px;overflow:hidden;">
          <div style="background:linear-gradient(135deg,#1a3a6b,#2d1b69);padding:32px 40px;text-align:center;">
            <div style="display:inline-flex;align-items:center;gap:10px;margin-bottom:8px;">
              <div style="background:#3b82f6;border-radius:10px;padding:8px;display:inline-flex;">
                <span style="color:white;font-size:18px;">⚡</span>
              </div>
              <span style="font-size:24px;font-weight:800;color:white;">SYNAPSE</span>
            </div>
            <p style="color:#94a3b8;margin:0;font-size:14px;">Crypto Intelligence Platform</p>
          </div>
          <div style="padding:40px;">
            <h2 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#f1f5f9;">Your Verification Code</h2>
            <p style="color:#94a3b8;margin:0 0 32px;font-size:14px;">Enter this code to enable Two-Factor Authentication on your account.</p>
            <div style="background:#1e2d4a;border:1px solid #334155;border-radius:12px;padding:24px;text-align:center;margin-bottom:24px;">
              <span style="font-size:40px;font-weight:800;letter-spacing:12px;color:#60a5fa;font-family:monospace;">${otp}</span>
            </div>
            <p style="color:#64748b;font-size:12px;margin:0;text-align:center;">
              ⏱ This code expires in <strong style="color:#94a3b8;">5 minutes</strong>.<br/>
              If you didn't request this, please ignore this email.
            </p>
          </div>
        </div>
      `,
    })

    return NextResponse.json({ success: true, message: `OTP sent to ${email}` })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error("send-otp error:", msg)
    return NextResponse.json({ error: "Failed to send OTP: " + msg }, { status: 500 })
  }
}
