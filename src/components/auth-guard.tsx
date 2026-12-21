"use client"

import { useEffect } from "react"
import { useRouter, usePathname } from "next/navigation"
import { useAuth } from "@/context/AuthContext"

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, isVerified } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (loading) return
    const isAuthRoute = pathname.startsWith("/auth")
    const isLanding = pathname === "/landing"
    const isPublicRoute = isAuthRoute || isLanding

    if (!user && !isPublicRoute) {
      router.push("/landing")
    } else if (user && !isVerified && pathname !== "/auth/register") {
      router.push("/auth/register")
    } else if (user && isVerified && isAuthRoute) {
      router.push("/")
    }
  }, [user, loading, isVerified, pathname, router])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-11 w-11 rounded-full bg-primary text-primary-foreground flex items-center justify-center animate-pulse">
            <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
            </svg>
          </div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground">
            Initializing SYNAPSE 2.0…
          </p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
