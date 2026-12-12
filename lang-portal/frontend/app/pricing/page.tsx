"use client"

import { PricingTable } from "@clerk/nextjs"
import { useTheme } from "next-themes"
import Link from "next/link"
import { useSubscription } from "@/components/subscription/subscription-gate"
import { useTourContinuation } from "@/hooks/use-tour-continuation"

// Clerk renders its own markup, so its colours are passed in per theme.
// Backgrounds are transparent so the table inherits the page container.
const CLERK_LIGHT = {
    colorPrimary: "#2563eb",
    colorText: "#0f172a",
    colorTextSecondary: "#475569",
    colorBackground: "transparent",
    colorInputBackground: "#ffffff",
    colorInputText: "#0f172a",
}

const CLERK_DARK = {
    colorPrimary: "#2563eb",
    colorText: "#f8fafc",
    colorTextSecondary: "#94a3b8",
    colorBackground: "transparent",
    colorInputBackground: "#0f172a",
    colorInputText: "#f8fafc",
}

export default function PricingPage() {
    const { isLoaded, hasActiveSubscription, plan } = useSubscription()
    const { resolvedTheme } = useTheme()
    const hasPaidPlan = isLoaded && hasActiveSubscription
    const heroTitle = hasPaidPlan ? "Manage Your Plan" : "Choose Your Plan"
    const heroDescription = hasPaidPlan
        ? "Your subscription is active. Review available plans anytime if you want to switch or upgrade."
        : "Unlock all AI-powered features and accelerate your Japanese learning journey"

    // Continue tour if needed
    useTourContinuation()

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 pb-20">
            <header>
                <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{heroTitle}</h1>
                <p className="mt-1 text-sm text-muted-foreground md:text-base">{heroDescription}</p>
            </header>

            <section className="rounded-sm border border-border bg-card text-card-foreground">
                {hasPaidPlan && (
                    <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-4 md:px-6">
                        <div>
                            <p className="text-xs text-muted-foreground">Current plan</p>
                            <p className="text-base font-medium capitalize">{plan}</p>
                        </div>
                        <p className="text-sm text-muted-foreground">Active</p>
                    </div>
                )}

                <div className="p-4 md:p-6">
                    <PricingTable
                        newSubscriptionRedirectUrl="/study"
                        appearance={{
                            variables: {
                                ...(resolvedTheme === "dark" ? CLERK_DARK : CLERK_LIGHT),
                                borderRadius: "2px",
                            },
                            elements: {
                                rootBox: "w-full gap-4",
                                card: "rounded-sm border border-border bg-transparent shadow-none",
                                badge: "rounded-sm bg-primary text-primary-foreground",
                                formButtonPrimary: "rounded-sm bg-primary text-primary-foreground shadow-none hover:bg-primary/90",
                            },
                        }}
                    />
                </div>

                <p className="border-t border-border px-4 py-4 text-sm text-muted-foreground md:px-6">
                    {hasPaidPlan ? "Plan changes are subject to our " : "By subscribing, you agree to our "}
                    <Link href="/terms" className="text-foreground underline underline-offset-4 hover:text-primary">
                        Terms of Service
                    </Link>
                    {" "}and{" "}
                    <Link href="/privacy" className="text-foreground underline underline-offset-4 hover:text-primary">
                        Privacy Policy
                    </Link>
                    {!hasPaidPlan && " If you subscribe during the free trial, you will not be charged until the free trial period ends."}
                    .
                </p>
            </section>
        </main>
    )
}
