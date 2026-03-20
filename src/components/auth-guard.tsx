"use client"

import { useEffect } from "react"
import { useRouter, usePathname } from "next/navigation"
import { useAuth } from "@/context/AuthContext"

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, isVerified } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!loading) {
      const isPublicRoute = pathname.startsWith("/auth") || pathname === "/landing"
      
      if (!user && !isPublicRoute) {
        // Unauthenticated: show landing page first
        router.push("/landing")
      } else if (user && !isVerified && pathname !== "/auth/register") {
        // Authenticated but not verified: force OTP step on register page
        router.push("/auth/register")
      } else if (user && isVerified && isPublicRoute && pathname !== "/landing") {
        // Authenticated and verified: go to dashboard
        router.push("/")
      }
    }
  }, [user, loading, isVerified, pathname, router])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{background: "hsl(222, 47%, 8%)"}}>
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="h-12 w-12 rounded-xl bg-blue-600 flex items-center justify-center animate-pulse">
              <svg className="h-6 w-6 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
              </svg>
            </div>
          </div>
          <p className="text-muted-foreground text-sm">Loading SYNAPSE...</p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
