import type React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { IBM_Plex_Mono, Shippori_Mincho_B1, Zen_Kaku_Gothic_New } from "next/font/google";
import "@/styles/globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import ClientLayout from "./ClientLayout";
import { clerkAppearance } from "@/lib/clerk-appearance";

const CLERK_JS_VERSION = process.env.NEXT_PUBLIC_CLERK_JS_VERSION || "5.124.0";

// Display: a Japanese Mincho serif for headings and kanji.
const display = Shippori_Mincho_B1({
  weight: ["500", "700", "800"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-shippori",
  preload: true,
});

// Body: a Japanese gothic that also sets Latin text cleanly.
const sans = Zen_Kaku_Gothic_New({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-zen",
  preload: true,
});

// Labels and numerals.
const mono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-plex",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: "Sorami - AI-Powered Japanese Language Learning Platform",
    template: "%s | Sorami"
  },
  description: "Elevate your Japanese language learning journey with Sorami's immersive AI-powered tools. Practice with live speaking, interactive flashcards, AI chat tutor, speech-to-image learning, and comprehensive JLPT-aligned content.",
  keywords: [
    "Japanese language learning",
    "JLPT preparation",
    "AI language tutor",
    "Japanese flashcards",
    "kanji learning",
    "Japanese vocabulary",
    "language learning app",
    "Japanese study tools",
    "AI-powered learning",
    "Japanese conversation practice"
  ],
  authors: [{ name: "Sorami" }],
  creator: "Sorami",
  publisher: "Sorami",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://sorami.aljufairi.org'),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: '/',
    siteName: 'Sorami',
    title: 'Sorami - AI-Powered Japanese Language Learning Platform',
    description: 'Elevate your Japanese language learning journey with Sorami\'s immersive AI-powered tools. Practice with live speaking, interactive flashcards, AI chat tutor, and comprehensive JLPT-aligned content.',
    images: [
      {
        url: '/logo.svg',
        width: 1200,
        height: 630,
        alt: 'Sorami - Japanese Language Learning Platform',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Sorami - AI-Powered Japanese Language Learning Platform',
    description: 'Elevate your Japanese language learning journey with Sorami\'s immersive AI-powered tools.',
    images: ['/logo.svg'],
    creator: '@sorami',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: '/fav.ico',
    shortcut: '/fav.ico',
    apple: '/fav.ico',
  },
  verification: {
    // Add verification codes when available
    // google: 'verification_token',
    // yandex: 'verification_token',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Read the per-request nonce set by middleware so Next/Clerk scripts receive it
  const cspNonce = (await headers()).get("x-nonce") || undefined;

  return (
    <ClerkProvider
      dynamic
      appearance={clerkAppearance}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/study"
      signUpFallbackRedirectUrl="/study"
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      clerkJSVersion={CLERK_JS_VERSION}
      nonce={cspNonce}
    >
      <html lang="en" suppressHydrationWarning>
        <body
          className={`${display.variable} ${sans.variable} ${mono.variable} font-sans bg-background text-foreground antialiased`}
          suppressHydrationWarning
          data-csp-nonce={cspNonce}
        >
          <ClientLayout nonce={cspNonce}>{children}</ClientLayout>
        </body>
      </html>
    </ClerkProvider>
  );
}
