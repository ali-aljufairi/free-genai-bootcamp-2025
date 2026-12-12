"use client"

import { useState } from "react"
import { addMonths, eachDayOfInterval, endOfMonth, format, isSameDay, startOfMonth } from "date-fns"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useActivityDates } from "@/hooks/api/useDashboard"
import { cn } from "@/lib/utils"

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export function StreakCalendar() {
  const { data, isLoading, isError, refetch } = useActivityDates()
  const [offset, setOffset] = useState(0)

  const today = new Date()
  const month = addMonths(startOfMonth(today), offset)
  const days = eachDayOfInterval({ start: month, end: endOfMonth(month) })
  // The API returns calendar dates. Keep the date portion even when a timestamp is present.
  const studied = new Set(data?.dates?.map(date => date.slice(0, 10)))
  const calendar = days.map(date => {
    const key = format(date, "yyyy-MM-dd")
    return { date, key, active: studied.has(key) }
  })
  const count = calendar.filter(day => day.active).length

  return (
    <section aria-label="Study calendar" className="min-w-0 p-5 sm:p-6 xl:p-8">
      <div className="flex items-center justify-between gap-1">
        <h2 className="font-display text-xl font-medium tracking-tight sm:text-2xl" aria-live="polite">
          {format(month, "MMMM yyyy")}
        </h2>
        <div className="flex">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Previous month"
            onClick={() => setOffset(current => current - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Next month"
            disabled={offset === 0}
            onClick={() => setOffset(current => current + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="mt-4 h-60" role="status" aria-label="Loading study calendar" />
      ) : isError && !data ? (
        <p role="status" className="mt-5 text-sm text-muted-foreground">
          We couldn’t load your study calendar.{" "}
          <button type="button" className="text-sea underline" onClick={() => refetch()}>Try again</button>
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-7 justify-items-center gap-y-2 text-sm tabular-nums">
            {weekdays.map(day => (
              <span key={day} aria-hidden="true" className="pb-1 text-xs font-medium text-muted-foreground">{day}</span>
            ))}
            {calendar.map(({ date, key, active }, index) => {
              const current = isSameDay(date, today)
              const label = format(date, "EEEE, MMMM d") + (active ? ", studied" : "")
              return (
                <time
                  key={key}
                  dateTime={key}
                  aria-current={current ? "date" : undefined}
                  title={label}
                  style={index === 0 ? { gridColumnStart: month.getDay() + 1 } : undefined}
                  className={cn(
                    "grid size-7 place-items-center rounded-full sm:size-8",
                    active && "bg-sea font-medium text-white",
                    current && "ring-2 ring-vermilion ring-offset-2 ring-offset-card",
                    date > today && "text-muted-foreground/70",
                  )}
                >
                  <span aria-hidden="true">{date.getDate()}</span>
                  <span className="sr-only">{label}</span>
                </time>
              )
            })}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-sea" />
              {count} {count === 1 ? "day" : "days"} studied
            </span>
            {offset === 0 && (
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-full border-2 border-vermilion" />
                Today
              </span>
            )}
          </div>
        </>
      )}
    </section>
  )
}
