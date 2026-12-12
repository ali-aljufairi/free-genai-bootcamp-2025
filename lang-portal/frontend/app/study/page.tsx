"use client"

import Link from "next/link"
import { RotateCcw } from "lucide-react"
import { StudySessionHub } from "@/components/study-session/study-session-hub"
import { Button } from "@/components/ui/button"
import { usePreserveScrollPosition } from "@/hooks/use-preserve-state"

export default function StudyPage() {
  const containerRef = usePreserveScrollPosition("study-hub")

  return (
    <section ref={containerRef} className="mx-auto w-full max-w-6xl space-y-6">
      <header id="study-hub-header" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h1 className="font-display text-4xl font-medium tracking-tight sm:text-5xl">Study</h1>
          <span lang="ja" className="text-base tracking-widest text-sea">学習</span>
        </div>
        <Button asChild variant="outline" className="rounded-full">
          <Link href="/srs-review">
            <RotateCcw aria-hidden="true" /> Review
          </Link>
        </Button>
      </header>
      <StudySessionHub />
    </section>
  )
}
