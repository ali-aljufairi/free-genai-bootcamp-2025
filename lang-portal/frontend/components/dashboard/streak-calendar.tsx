"use client"
import { useActivityDates } from "@/hooks/api/useDashboard"
import { useMemo } from "react"
import { cn } from "@/lib/utils"

export function StreakCalendar() {
  const { data, isLoading, error } = useActivityDates()

  // Convert activity dates to a map for quick lookup
  const activityData = useMemo<Record<string, boolean>>(() => {
    if (error) {
      return {}
    }

    const activityMap: { [key: string]: boolean } = {}

    if (data?.dates && Array.isArray(data.dates)) {
      data.dates.forEach((dateStr: string) => {
        // Ensure date is in correct format (YYYY-MM-DD)
        let normalizedDate = dateStr;
        if (normalizedDate.includes('T')) {
          normalizedDate = normalizedDate.split('T')[0];
        }
        activityMap[normalizedDate] = true;
      });
    }

    return activityMap;
  }, [data?.dates, error]);

  // Generate last 28 days (4 weeks)
  const days = useMemo(() => {
    return Array.from({ length: 28 }, (_, i) => {
      const date = new Date()
      date.setDate(date.getDate() - 27 + i)
      const dateKey = date.toISOString().split('T')[0] // YYYY-MM-DD format
      return {
        date,
        dateKey,
        hasActivity: activityData[dateKey] || false,
      }
    })
  }, [activityData])

  // Group days by week
  const weeks = useMemo(() => {
    const result = []
    for (let i = 0; i < days.length; i += 7) {
      result.push(days.slice(i, i + 7))
    }
    return result
  }, [days])

  // Get day names for the header
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

  return (
    <div className="w-full">
      {error && (
        <p className="mb-3 text-xs text-muted-foreground">
          Calendar data is temporarily unavailable.
        </p>
      )}

      <div className="mb-1.5 grid grid-cols-7 gap-1">
        {dayNames.map((day) => (
          <div key={day} className="py-0.5 text-center text-xs text-muted-foreground">
            {day}
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="flex h-[140px] items-center justify-center">
          <p className="text-sm text-muted-foreground">Loading calendar data…</p>
        </div>
      ) : (
        <div className="space-y-1">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="grid grid-cols-7 gap-1">
              {week.map((day, dayIndex) => {
                const isToday = new Date().toDateString() === day.date.toDateString()
                return (
                  <div
                    key={dayIndex}
                    className={cn(
                      "flex aspect-square items-center justify-center rounded-sm text-xs tabular-nums",
                      day.hasActivity ? "bg-primary/25 text-foreground" : "bg-muted text-muted-foreground",
                      isToday && "ring-1 ring-primary"
                    )}
                    title={`${day.date.toLocaleDateString()}${day.hasActivity ? " - Activity completed" : ""}`}
                  >
                    {day.date.getDate()}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
