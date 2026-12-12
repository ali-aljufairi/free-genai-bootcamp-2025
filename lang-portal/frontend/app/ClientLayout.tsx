"use client"

import Sidebar from "@/components/layout/sidebar"
import Navbar from "@/components/layout/navbar"
import Footer from "@/components/layout/footer"
import MobileHeader from "@/components/layout/mobile-header"
import { usePathname } from "next/navigation"
import { ErrorBoundary } from "@/components/common/error-boundary"
import type React from "react"
import { ThemeProvider } from "@/components/providers/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useEffect } from "react"
import PostHogUserIdentity from "@/components/providers/posthog-user-identity"
// Import the instrumentation client for Sentry
import "../instrumentation-client"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      refetchOnWindowFocus: false,
    },
  },
})

export default function ClientLayout({ children, nonce }: { children: React.ReactNode; nonce?: string }) {
  const pathname = usePathname()
  useEffect(() => {
    if (nonce) {
      // Expose the nonce to client-side scripts that may need it (e.g., Clerk/Next)
      ; (window as unknown as { __cspNonce?: string }).__cspNonce = nonce
    }
  }, [nonce])
  const isHomePage = pathname === "/"
  const isAuthPage = pathname?.startsWith("/sign-in") || pathname?.startsWith("/sign-up")
  const isPublicPage = pathname === "/pricing" || pathname === "/terms" || pathname === "/privacy" || pathname === "/business-info"
  const isMarketingPage = isHomePage || isPublicPage
  let content: React.ReactNode

  if (isMarketingPage) {
    // Marketing pages scroll as a document; the navbar is sticky above them.
    content = (
      <div className="flex min-h-screen flex-col">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </div>
    )
  } else if (isAuthPage) {
    content = (
      <main className="flex min-h-screen items-center justify-center p-4 md:p-8">
        {children}
      </main>
    )
  } else {
    // App shell: the page never scrolls. The sidebar and the top bar stay put and
    // only <main> scrolls, so the scrollbar always starts below the header.
    content = (
      <div className="flex h-dvh overflow-hidden">
        <Sidebar />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <MobileHeader />
          <main className="min-h-0 flex-1 overflow-y-auto p-4 pb-20 md:p-6 md:pb-6 lg:p-8">
            <ErrorBoundary>
              {children}
            </ErrorBoundary>
          </main>
        </div>
      </div>
    )
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        enableSystem
        disableTransitionOnChange
        nonce={nonce}
      >
        <PostHogUserIdentity />
        {content}
        <Toaster />
      </ThemeProvider>
    </QueryClientProvider>
  )
}
