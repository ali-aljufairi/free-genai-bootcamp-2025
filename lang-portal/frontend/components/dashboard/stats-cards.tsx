"use client"

import { ArrowUpRight } from "lucide-react"
import Link from "next/link"
import { Skeleton } from "@/components/ui/skeleton"
import { useQuickStats } from "@/hooks/api/useDashboard"

interface StatsProps {
  level?: number
  loadingLevel: boolean
}

export function StatsCards({ level, loadingLevel }: StatsProps) {
  const { data, isLoading, isError, refetch } = useQuickStats()
  const streak = data?.study_streak_days
  const stats = [
    { label: "Study streak", value: streak == null ? null : `${streak} ${streak === 1 ? "day" : "days"}` },
    { label: "Study sessions", value: data?.total_study_sessions?.toLocaleString() },
    { label: "JLPT level", value: level && level >= 1 && level <= 5 ? `N${level}` : null, href: "/settings/preferences", loading: loadingLevel },
    { label: "Due for review", value: data?.items_in_review?.toLocaleString(), href: "/srs-review" },
  ]

  return (
    <section aria-label="Study summary" className="@container bg-secondary/45">
      <dl className="grid grid-cols-2 @2xl:grid-cols-4">
        {stats.map(({ label, value, href, loading = isLoading }) => (
          <div
            key={label}
            className="relative px-5 py-5 odd:border-r @max-2xl:nth-[-n+2]:border-b @2xl:not-last:border-r @2xl:px-6 @2xl:py-7 xl:px-8"
          >
            <dt className="text-sm font-medium text-muted-foreground">
              {href ? (
                <Link href={href} className="flex items-center gap-1 text-sea after:absolute after:inset-0 hover:underline">
                  {label}
                  <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
                </Link>
              ) : label}
            </dt>
            <dd className="mt-1.5 font-display text-3xl font-medium tracking-tight tabular-nums lg:text-4xl">
              {loading ? <Skeleton className="h-9 w-16" /> : value ?? (
                <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {isError && (
        <p role="status" className="px-5 pb-4 text-sm text-muted-foreground sm:px-6 xl:px-8">
          Study totals could not be updated.{" "}
          <button type="button" className="text-sea underline" onClick={() => refetch()}>Try again</button>
        </p>
      )}
    </section>
  )
}
