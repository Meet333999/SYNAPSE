import { NextRequest, NextResponse } from "next/server"
import {
  OTP_COOKIE_NAME,
  hashOtpValue,
  signChallengeCookie,
  verifyChallengeCookie,
} from "../send-otp/route"

const MAX_ATTEMPTS = 3

export async function POST(req: NextRequest) {
  try {
    const { uid, otp } = (await req.json()) as { uid?: string; otp?: string }

    if (!uid || !otp || otp.trim().length !== 6) {
      return NextResponse.json({ error: "Invalid request. OTP must be 6 digits." }, { status: 400 })
    }

    const record = verifyChallengeCookie(req.cookies.get(OTP_COOKIE_NAME)?.value)
    if (!record || record.uid !== uid) {
      return NextResponse.json(
        { error: "No active OTP challenge found. Please request a new code." },
        { status: 404 }
      )
    }

    if (Date.now() > record.exp) {
      const expired = NextResponse.json(
        { error: "OTP expired. Please request a new one." },
        { status: 410 }
      )
      expired.cookies.delete(OTP_COOKIE_NAME)
      return expired
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      const blocked = NextResponse.json(
        { error: "Too many attempts. Request a new OTP." },
        { status: 429 }
      )
      blocked.cookies.delete(OTP_COOKIE_NAME)
      return blocked
    }

    const expected = hashOtpValue(otp.trim(), uid)
    if (expected !== record.otpHash) {
      const nextAttempts = record.attempts + 1
      const left = MAX_ATTEMPTS - nextAttempts
      const errRes = NextResponse.json(
        {
          error:
            left > 0
              ? `Incorrect code. ${left} attempt${left !== 1 ? "s" : ""} remaining.`
              : "Too many incorrect attempts. Please request a new OTP.",
        },
        { status: 401 }
      )
      if (left <= 0) {
        errRes.cookies.delete(OTP_COOKIE_NAME)
      } else {
        errRes.cookies.set(
          OTP_COOKIE_NAME,
          signChallengeCookie({ ...record, attempts: nextAttempts }),
          {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: Math.max(1, Math.ceil((record.exp - Date.now()) / 1000)),
          }
        )
      }
      return errRes
    }

    // Success — clear OTP cookie; authenticated client persists twoFaEnabled to Firestore
    const okRes = NextResponse.json({ success: true, message: "2FA verified successfully." })
    okRes.cookies.delete(OTP_COOKIE_NAME)
    return okRes
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error("verify-otp error:", msg)
    return NextResponse.json({ error: "Verification failed: " + msg }, { status: 500 })
  }
}
