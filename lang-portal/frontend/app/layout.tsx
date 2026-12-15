import type { Metadata } from "next"
import { headers } from "next/headers"
import localFont from "next/font/local"
import Script from "next/script"
import { ClerkProvider } from "@clerk/nextjs"
import { clerkAppearance } from "@/lib/clerk-appearance"
import { siteOrigin } from "@/lib/site"
import { loadDashboardStart } from "@/lib/server/dashboard-start"
import "@/styles/globals.css"
import ClientLayout from "./ClientLayout"

const outfit = localFont({
  src: "./fonts/outfit.woff2",
  weight: "100 900",
  variable: "--font-outfit",
  display: "swap",
  preload: true,
})

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: "Sorami · Learn Japanese", template: "%s | Sorami" },
  description:
    "Start reading Japanese with kana, build vocabulary and practice for the JLPT with short lessons, listening and spaced review.",
  applicationName: "Sorami",
  icons: { icon: "/logo.svg", apple: "/apple-touch-icon.png" },
  formatDetection: { telephone: false },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const request = await headers()
  const nonce = request.get("x-nonce") || undefined
  const dashboard = request.get("x-sorami-initial-dashboard") === "1" ? await loadDashboardStart() : undefined
  return (
    <ClerkProvider
      dynamic
      appearance={clerkAppearance}
      nonce={nonce}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/onboarding"
      clerkJSVersion={process.env.NEXT_PUBLIC_CLERK_JS_VERSION || "5.124.0"}
    >
      <html lang="en" className={outfit.variable} suppressHydrationWarning>
        <body data-csp-nonce={nonce}>
          <ClientLayout nonce={nonce} dashboard={dashboard}>
            {children}
          </ClientLayout>
          {process.env.NODE_ENV === "production" && (
            <Script
              nonce={nonce}
              src="https://metrics.aljufairi.org/script.js"
              data-website-id="ecc56baf-e000-4052-a434-f179dac587dc"
              data-paths="/,/pricing"
              strategy="afterInteractive"
            />
          )}
        </body>
      </html>
    </ClerkProvider>
  )
}
