"use client"

import { use, useCallback } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth } from "@clerk/nextjs"
import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react"
import { CompanionStudy } from "@/components/study/companion-study"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"

export default function CompanionStudySessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { has, isLoaded, isSignedIn, userId } = useAuth()
  const client = useApiClient()
  const router = useRouter()
  const onComplete = useCallback(() => router.push("/study"), [router])
  const usage = useQuery({
    queryKey: ["companion-usage", userId, id],
    queryFn: () => createApiService(client).subscription.getUsageCount(),
    enabled: isLoaded && isSignedIn && !!userId,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
    retry: false,
  })

  const isPro = has?.({ plan: "pro" }) || usage.data?.plan === "pro"
  const isBasic = has?.({ plan: "basic" }) || usage.data?.plan === "basic"
  const atLimit = !isPro && isBasic && usage.data?.plan === "basic" && usage.data.remaining <= 0
  const checking = !isLoaded || (isSignedIn && usage.isPending)
  const needsPlan = !isSignedIn || (!isPro && !isBasic)
  const unavailable = isSignedIn && needsPlan && usage.isError

  if (!checking && !needsPlan && !atLimit) {
    const count = usage.data
    return (
      <CompanionStudy
        key={id}
        sessionId={id}
        onComplete={onComplete}
        usageInline={
          !isPro && count?.plan === "basic" ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span>
                <strong className="text-foreground">
                  {count.session_count} of {count.limit}
                </strong>{" "}
                calls this month
              </span>
              <span>{count.remaining} left</span>
              {count.remaining <= 3 && (
                <Link href="/pricing" className="text-link">
                  Upgrade
                </Link>
              )}
            </div>
          ) : null
        }
      />
    )
  }

  return (
    <section className="mx-auto max-w-5xl">
      <div className="mb-5 flex min-h-11 items-center gap-4">
        <Link
          href="/study"
          aria-label="Study activities"
          className="grid size-11 place-items-center text-primary hover:bg-muted"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Conversation</h1>
      </div>
      <div className="border-y border-border py-9 sm:py-14">
        {checking ? (
          <p role="status" className="flex items-center gap-2 text-muted-foreground">
            <Loader2 aria-hidden className="size-5 motion-safe:animate-spin" />
            Checking your plan…
          </p>
        ) : unavailable ? (
          <>
            <p role="alert">We couldn’t check your plan. Check your connection and try again.</p>
            <button type="button" className="action mt-5" onClick={() => void usage.refetch()}>
              Try again
            </button>
          </>
        ) : (
          <>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              {!isSignedIn
                ? "Sign in to practice"
                : atLimit
                  ? "Monthly call limit reached"
                  : "Practice with an AI partner"}
            </h2>
            <p className="mt-3 max-w-lg text-muted-foreground">
              {atLimit
                ? "You’ve used all your Basic calls this month. Come back next month or switch to Pro for unlimited calls."
                : "Basic includes a monthly allowance of voice calls. Pro includes unlimited calls."}
            </p>
            <Link href={isSignedIn ? "/pricing" : "/sign-in"} className="action mt-6">
              {isSignedIn ? (atLimit ? "Upgrade to Pro" : "View plans") : "Sign in"}{" "}
              <ArrowRight aria-hidden />
            </Link>
          </>
        )}
      </div>
    </section>
  )
}
