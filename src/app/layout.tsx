import type { Metadata } from "next"
import { Geist, Inter } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { AuthProvider } from "@/context/AuthContext"
import { MarketDataProvider } from "@/context/MarketDataContext"
import { AuthGuard } from "@/components/auth-guard"
import { AppShell } from "@/components/app-shell"

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
})

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
})

export const metadata: Metadata = {
  title: "SYNAPSE 2.0 — Multimodal Crypto Forecasting & Intelligence",
  description:
    "Multimodal AI-powered cryptocurrency forecasting and market intelligence integrating Amazon Chronos-2 & Chronos-3, PELT regime detection, live Binance data, and Gemini analysis.",
  keywords: "crypto, bitcoin, chronos-2, chronos-3, forecasting, portfolio, AI, market intelligence",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geist.variable} ${inter.variable} antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={true}
          disableTransitionOnChange
        >
          <AuthProvider>
            <MarketDataProvider>
              <AuthGuard>
                <AppShell>{children}</AppShell>
              </AuthGuard>
            </MarketDataProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
