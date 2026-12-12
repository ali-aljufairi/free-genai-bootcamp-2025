"use client"

import { ArrowRight, BookOpen } from "lucide-react"
import Link from "next/link"
import { Skeleton } from "@/components/ui/skeleton"
import { useStudyProgress } from "@/hooks/api/useDashboard"

export function VocabularyProgress() {
  const { data, isLoading, isError, refetch } = useStudyProgress()
  const studied = data?.total_words_studied
  const total = data?.total_available_words
  const fraction = total && studied != null ? Math.min(1, studied / total) : 0

  return (
    <section className="flex flex-wrap items-center gap-4 p-5 sm:p-6 xl:px-8">
      <div className="relative grid size-14 shrink-0 place-items-center text-sea" aria-hidden="true">
        <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" fill="none" strokeWidth={4}>
          <circle cx="28" cy="28" r="25" stroke="var(--border)" />
          <circle cx="28" cy="28" r="25" stroke="currentColor" pathLength="1" strokeDasharray={`${fraction} 1`} />
        </svg>
        <BookOpen className="size-5" />
      </div>
      <div className="flex-1 basis-40">
        <h2 className="font-display text-xl font-medium tracking-tight sm:text-2xl">Vocabulary</h2>
        {isLoading ? (
          <Skeleton className="mt-1 h-5 w-full max-w-52" role="status" aria-label="Loading vocabulary progress" />
        ) : isError || studied == null ? (
          <p role="status" className="text-sm text-muted-foreground">
            Progress is unavailable.{" "}
            <button type="button" className="text-sea underline" onClick={() => refetch()}>Try again</button>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground tabular-nums">
            {studied.toLocaleString()}{total ? ` of ${total.toLocaleString()}` : ""} words studied
          </p>
        )}
      </div>
      <Link href="/vocabulary" className="inline-flex items-center gap-2 text-sm font-medium text-sea hover:underline">
        Browse vocabulary <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  )
}
