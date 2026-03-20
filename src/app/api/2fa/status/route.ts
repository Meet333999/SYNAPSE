import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/firebase"
import { doc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore"

// GET /api/2fa/status?uid=...
export async function GET(req: NextRequest) {
  const uid = req.nextUrl.searchParams.get("uid")
  if (!uid) return NextResponse.json({ error: "Missing uid" }, { status: 400 })

  try {
    const userSnap = await getDoc(doc(db, "users", uid))
    if (!userSnap.exists()) return NextResponse.json({ enabled: false })
    const data = userSnap.data() as { twoFaEnabled?: boolean }
    return NextResponse.json({ enabled: data.twoFaEnabled === true })
  } catch (err) {
    console.error("check-2fa error:", err)
    return NextResponse.json({ error: "Failed to check status" }, { status: 500 })
  }
}

// POST /api/2fa/status — disable 2FA
export async function POST(req: NextRequest) {
  try {
    const { uid } = await req.json() as { uid: string }
    if (!uid) return NextResponse.json({ error: "Missing uid" }, { status: 400 })
    await updateDoc(doc(db, "users", uid), {
      twoFaEnabled: false,
      twoFaDisabledAt: serverTimestamp(),
    })
    return NextResponse.json({ success: true, message: "2FA disabled." })
  } catch (err) {
    console.error("disable-2fa error:", err)
    return NextResponse.json({ error: "Failed to disable 2FA" }, { status: 500 })
  }
}
