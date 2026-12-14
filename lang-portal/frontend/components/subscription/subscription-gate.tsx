"use client"

import { useAuth } from "@clerk/nextjs"
import { usePlan } from "@/hooks/api/usePlan"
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
        {isSignedIn && (
          <Link className="text-link" href="/pricing#trial">
            Redeem a code
          </Link>
        )}
        <Link className="text-link" href="/learn">
          Try a free lesson
        </Link>
      </div>
    </section>
  )
}

export function useSubscription() {
  const { isSignedIn, isLoaded, has } = useAuth()
  const query = usePlan()
  const fallback = has?.({ plan: "pro" }) ? "pro" : has?.({ plan: "basic" }) ? "basic" : "free"
  const plan = isSignedIn ? (query.data?.plan ?? fallback) : null
  return {
    isLoaded: isLoaded && (!isSignedIn || !query.isPending),
    hasActiveSubscription: plan === "basic" || plan === "pro",
    isPro: plan === "pro",
    isBasic: plan === "basic",
    isFree: plan === "free",
    plan,
  }
}
