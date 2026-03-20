import { NextRequest, NextResponse } from "next/server"
import * as crypto from "crypto"
import { otpStore } from "../send-otp/route"
import { db } from "@/lib/firebase"
import { doc, updateDoc, serverTimestamp } from "firebase/firestore"

const MAX_ATTEMPTS = 3

function hashOTP(otp: string, uid: string): string {
  return crypto.createHmac("sha256", uid).update(otp).digest("hex")
}

export async function POST(req: NextRequest) {
  try {
    const { uid, otp } = await req.json() as { uid?: string; otp?: string }

    if (!uid || !otp || otp.length !== 6) {
      return NextResponse.json({ error: "Invalid request. OTP must be 6 digits." }, { status: 400 })
    }

    const record = otpStore.get(uid)
    if (!record) {
      return NextResponse.json({ error: "No OTP found. Please request a new one." }, { status: 404 })
    }

    // Check expiry
    if (Date.now() > record.expiresAt) {
      otpStore.delete(uid)
      return NextResponse.json({ error: "OTP expired. Please request a new one." }, { status: 410 })
    }

    // Check attempt limit
    if (record.attempts >= MAX_ATTEMPTS) {
      otpStore.delete(uid)
      return NextResponse.json({ error: "Too many attempts. Request a new OTP." }, { status: 429 })
    }

    // Verify hash
    const expected = hashOTP(otp.trim(), uid)
    if (expected !== record.hashedOtp) {
      otpStore.set(uid, { ...record, attempts: record.attempts + 1 })
      const left = MAX_ATTEMPTS - record.attempts - 1
      return NextResponse.json({
        error: `Incorrect code. ${left} attempt${left !== 1 ? "s" : ""} remaining.`
      }, { status: 401 })
    }

    // Success — clear OTP record
    otpStore.delete(uid)

    // Mark 2FA enabled in Firestore
    try {
      await updateDoc(doc(db, "users", uid), {
        twoFaEnabled: true,
        twoFaEnabledAt: serverTimestamp(),
      })
    } catch (e) {
      console.warn("Could not update Firestore 2FA status:", e)
      // Non-fatal — OTP was correct, we report success
    }

    return NextResponse.json({ success: true, message: "2FA enabled successfully." })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error("verify-otp error:", msg)
    return NextResponse.json({ error: "Verification failed: " + msg }, { status: 500 })
  }
}
