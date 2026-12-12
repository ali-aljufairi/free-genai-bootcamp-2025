"use client"

import { StudySessionHub } from "@/components/study-session/study-session-hub"
import { usePreserveScrollPosition } from "@/hooks/use-preserve-state"
import { useTourContinuation } from "@/hooks/use-tour-continuation"

export default function StudyPage() {
  // Preserve scroll position when navigating away and back
  const containerRef = usePreserveScrollPosition('study-hub')
  // Continue tour if needed
  useTourContinuation()

  return (
    <div ref={containerRef as any} className="mx-auto w-full max-w-3xl">
      <section className="overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm">
        <header id="study-hub-header" className="hidden flex-col gap-1 border-b px-5 py-4 sm:px-6 md:flex">
          <h1 className="text-lg font-semibold tracking-tight">Study Session Hub</h1>
          <p className="text-sm text-muted-foreground">Choose an activity and start learning.</p>
        </header>

        <StudySessionHub />
      </section>
    </div>
  )
}
