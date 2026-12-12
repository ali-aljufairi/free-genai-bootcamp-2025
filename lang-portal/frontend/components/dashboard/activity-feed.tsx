"use client"

import { useState } from "react"
import { format, isThisYear, isToday, isValid, isYesterday } from "date-fns"
import {
  ArrowRight, BookOpen, BookOpenCheck, ChevronDown, ChevronUp, Layers,
  MessageCircle, Mic, NotebookPen, PenLine, Puzzle, Search, Star,
} from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useRecentActivities } from "@/hooks/api/useDashboard"

const icons = {
  quiz: BookOpenCheck,
  flashcards: Layers,
  chat: MessageCircle,
  drawing: PenLine,
  speech: Mic,
  agent: Search,
  achievement: Star,
  word_builder: Puzzle,
}

function ActivityTime({ timestamp }: { timestamp: string }) {
  const date = new Date(timestamp)
  if (!timestamp || !isValid(date)) return null

  const day = isToday(date) ? "Today" : isYesterday(date) ? "Yesterday" :
    format(date, isThisYear(date) ? "MMM d" : "MMM d, yyyy")

  return (
    <time dateTime={timestamp} className="text-right text-xs leading-5 text-muted-foreground tabular-nums">
      {day}
      <span className="block">{format(date, "HH:mm")}</span>
    </time>
  )
}

const initialCount = 4

export function ActivityFeed() {
  const { data, isLoading, isError, refetch } = useRecentActivities(10)
  const [expanded, setExpanded] = useState(false)
  const activities = data?.items ?? []
  const visible = expanded ? activities : activities.slice(0, initialCount)

  return (
    <section className="min-w-0 p-5 sm:p-6 xl:p-8">
      <h2 className="font-display text-2xl font-medium tracking-tight">Recent activity</h2>
      {isLoading ? (
        <div role="status" className="mt-5 space-y-4">
          <span className="sr-only">Loading activity</span>
          {Array.from({ length: initialCount }, (_, i) => <Skeleton key={i} className="h-12" />)}
        </div>
      ) : isError && !data ? (
        <p role="status" className="mt-5 text-sm text-muted-foreground">
          We couldn’t load your recent activity.{" "}
          <button type="button" className="text-sea underline" onClick={() => refetch()}>Try again</button>
        </p>
      ) : !activities.length ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center lg:py-14">
          <NotebookPen className="size-9 text-sea" strokeWidth={1.4} aria-hidden="true" />
          <p className="max-w-64 text-sm leading-relaxed text-muted-foreground">
            Your study sessions will appear here. Try a few words to get started.
          </p>
          <Link href="/study/words" className="inline-flex items-center gap-2 text-sm font-medium text-sea hover:underline">
            Try word flashcards <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <ol id="recent-activity" className="mt-3 divide-y">
            {visible.map((activity) => {
              const Icon = icons[activity.type] ?? BookOpen
              return (
                <li key={`${activity.type}-${activity.id}`} className="flex items-center gap-3 py-3 sm:gap-4">
                  <Icon className="size-5 shrink-0 text-sea" aria-hidden="true" />
                  <div className="min-w-0 flex-1 text-sm wrap-anywhere">
                    <p className="font-medium">{activity.name || "Study session"}</p>
                    {activity.description && <p className="text-muted-foreground">{activity.description}</p>}
                  </div>
                  <ActivityTime timestamp={activity.created_at} />
                </li>
              )
            })}
          </ol>
          {activities.length > initialCount && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-ml-3 mt-1 text-sea"
              aria-expanded={expanded}
              aria-controls="recent-activity"
              onClick={() => setExpanded(open => !open)}
            >
              {expanded ? "Show less" : `Show ${activities.length - initialCount} more`}
              {expanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
