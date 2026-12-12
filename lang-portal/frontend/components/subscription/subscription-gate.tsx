"use client"

import { useAuth, useUser } from "@clerk/nextjs"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowRight } from "lucide-react"

interface SubscriptionGateProps {
  children: React.ReactNode
  feature?: string
  showLoading?: boolean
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

export function SubscriptionGate({
  children,
  feature = "this feature",
  showLoading = true,
  fallback,
}: SubscriptionGateProps) {
  const { isSignedIn } = useAuth()
  const { isLoaded, hasActiveSubscription } = useSubscription()
  const path = usePathname()

  if (!isLoaded)
    return showLoading ? (
      <p className="py-16 text-center text-muted-foreground" role="status">
        Checking your plan…
      </p>
    ) : null
  if (isSignedIn && hasActiveSubscription) return <>{children}</>
  if (isSignedIn && fallback) return <>{fallback}</>

  return (
    <section className="mx-auto flex max-w-2xl flex-col items-center py-10 text-center sm:py-16">
      <LearnerMochi pose="think" alt="" width={190} height={169} />
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        {isSignedIn ? feature : "Sign in to practice"}
      </h1>
      <p className="my-4 max-w-md text-muted-foreground">
        {isSignedIn
          ? "Choose a study plan to use this activity, or keep learning with a free introductory lesson."
          : "Sign in to use " + feature + " and keep track of your progress."}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-6">
        <Link
          href={isSignedIn ? "/pricing" : "/sign-in?redirect_url=" + encodeURIComponent(path)}
          className="action"
        >
          {isSignedIn ? "Compare plans" : "Sign in"}
          <ArrowRight />
        </Link>
        <Link className="text-link" href="/learn">
          Try a free lesson
        </Link>
      </div>
    </section>
  )
}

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
