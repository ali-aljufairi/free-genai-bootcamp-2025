"use client"

import { useAuth, useUser } from "@clerk/nextjs"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Crown, Lock } from "lucide-react"

interface SubscriptionGateProps {
  children: React.ReactNode
  /** Feature name for display purposes */
  feature?: string
  /** If true, shows loading state while checking subscription */
  showLoading?: boolean
  /** Custom fallback component */
  fallback?: React.ReactNode
}

type NormalizedPlan = "basic" | "pro" | "free" | null

function normalizeSubscriptionPlan(rawPlan: unknown): NormalizedPlan {
  if (typeof rawPlan !== "string") {
    return null
  }

  const normalized = rawPlan.toLowerCase()
  if (normalized === "pro" || normalized === "basic" || normalized === "free") {
    return normalized
  }

  return null
}

function resolveSubscriptionState(has: ReturnType<typeof useAuth>["has"], metadataPlan: NormalizedPlan) {
  const hasBasicPlan = Boolean(has?.({ plan: "basic" }) || metadataPlan === "basic")
  const hasProPlan = Boolean(has?.({ plan: "pro" }) || metadataPlan === "pro")
  const hasFreePlan = Boolean(has?.({ plan: "free" }) || metadataPlan === "free")
  const hasActiveSubscription = hasBasicPlan || hasProPlan
  const plan: NormalizedPlan = hasProPlan ? "pro" : hasBasicPlan ? "basic" : hasFreePlan ? "free" : null

  return {
    hasActiveSubscription,
    isPro: hasProPlan,
    isBasic: hasBasicPlan,
    isFree: hasFreePlan,
    plan,
  }
}

/**
 * SubscriptionGate - Protects content behind subscription requirement
 * 
 * Uses Clerk's has() method to check if user has an active subscription plan.
 * This works with Clerk Billing - plans are configured in Clerk Dashboard.
 */
export function SubscriptionGate({
  children,
  feature = "this feature",
  showLoading = true,
  fallback
}: SubscriptionGateProps) {
  const { has, isLoaded: authLoaded } = useAuth()
  const { user, isLoaded: userLoaded } = useUser()
  const router = useRouter()

  const isLoaded = authLoaded && userLoaded
  const metadataPlan = normalizeSubscriptionPlan(user?.publicMetadata?.["subscription_plan"])
  const { hasActiveSubscription } = resolveSubscriptionState(has, metadataPlan)

  // Show loading state
  if (!isLoaded && showLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-muted" />
          <div className="h-4 w-32 bg-muted rounded" />
        </div>
      </div>
    )
  }

  // User not signed in
  if (isLoaded && !user) {
    return (
      <section className="mx-auto mt-8 max-w-lg rounded-sm border border-border bg-card text-card-foreground">
        <div className="flex items-start gap-4 px-6 py-6">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Sign In Required</h2>
            <p className="text-sm text-muted-foreground">Please sign in to access {feature}</p>
          </div>
        </div>
        <div className="flex justify-end border-t border-border px-6 py-4">
          <Button onClick={() => router.push('/sign-in')}>
            Sign In
          </Button>
        </div>
      </section>
    )
  }

  // User has no subscription
  if (isLoaded && user && !hasActiveSubscription) {
    if (fallback) {
      return <>{fallback}</>
    }

    return (
      <section className="mx-auto mt-8 max-w-lg rounded-sm border border-border bg-card text-card-foreground">
        <div className="flex items-start gap-4 px-6 py-6">
          <Crown className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Subscription Required</h2>
            <p className="text-sm text-muted-foreground">
              You need an active subscription to access {feature}. Subscribe now to unlock all learning features.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-border px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">Plans start at $10/month. Cancel anytime.</p>
          <Button onClick={() => router.push('/pricing')} className="shrink-0">
            View Plans & Subscribe
          </Button>
        </div>
      </section>
    )
  }

  // User has active subscription - show content
  return <>{children}</>
}

/**
 * useSubscription - Hook to check subscription status using Clerk's has() method
 */
export function useSubscription() {
  const { has, isLoaded: authLoaded } = useAuth()
  const { user, isLoaded: userLoaded } = useUser()

  const isLoaded = authLoaded && userLoaded
  const metadataPlan = normalizeSubscriptionPlan(user?.publicMetadata?.["subscription_plan"])
  const subscriptionState = resolveSubscriptionState(has, metadataPlan)

  return {
    isLoaded,
    ...subscriptionState,
  }
}
