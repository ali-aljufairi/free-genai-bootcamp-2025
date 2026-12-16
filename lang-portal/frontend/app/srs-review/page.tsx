"use client"

import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { StudyLink } from "@/components/study-session/study-link"
import { ArrowRight } from "lucide-react"
import { useQuickStats } from "@/hooks/api/useDashboard"
import { reviewQueues, reviewSchedule } from "@/components/dashboard/dashboard-data"

export default function ReviewPage() {
  const stats = useQuickStats()
  const due = stats.isError || stats.isPaused ? undefined : stats.data?.items_in_review
  const queues = reviewQueues(due, stats.data?.review_counts)
  return (
    <div className="mx-auto max-w-4xl">
      <section className="flex items-center justify-between gap-2 border-b border-border pb-6 sm:pb-10">
        <div>
          <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-5xl">Review</h1>
          <p className="mt-2 text-lg text-muted-foreground" role="status">
            {stats.isLoading ? (
              "Checking your queue…"
            ) : stats.isError || due == null ? (
              <>
                Your queue count is unavailable.{" "}
                <button className="text-primary underline" onClick={() => stats.refetch()}>
                  Retry
                </button>
              </>
            ) : due === 0 ? (
              `No reviews due now. ${reviewSchedule(stats.data)}`
            ) : (
              <>
                <strong className="text-primary">{due}</strong> {due === 1 ? "item" : "items"} due across all
                subjects.
              </>
            )}
          </p>
          {due === 0 && (
            <StudyLink
              className="mt-5 inline-flex items-center gap-3 font-semibold text-primary hover:underline"
              href="/study/words"
            >
              Study vocabulary <ArrowRight className="size-4" />
            </StudyLink>
          )}
        </div>
        <LearnerMochi
          width={180}
          height={160}
          pose={due === 0 ? "cheer" : "think"}
          alt=""
          className="w-1/3 max-w-44"
        />
      </section>
      {queues.map(({ slug, label, japanese, href, count }) => (
        <StudyLink
          className="group flex items-center gap-2 border-b border-border py-5 hover:text-primary sm:gap-9 sm:py-7"
          key={slug}
          eager
          href={href}
        >
          <span lang="ja" className="text-2xl font-bold text-primary sm:text-4xl">
            {japanese}
          </span>
          <span className="text-base font-semibold sm:text-2xl">{label}</span>
          <span className="ml-auto inline-flex items-center gap-2 text-sm font-medium tabular-nums text-primary sm:gap-4">
            {count !== undefined && <span>{count.toLocaleString("en")} due</span>}
            <ArrowRight className="size-5 shrink-0" aria-hidden />
          </span>
        </StudyLink>
      ))}
    </div>
  )
}
