"use client"

import { useAuth } from "@clerk/nextjs"
import { useQuery } from "@tanstack/react-query"
import { useUserSettings } from "@/hooks/api/useUserSettings"
import { useApiClient } from "@/hooks/useApiClient"
import { dashboardKey } from "@/lib/learner-start"
import type { QuickStats } from "@/types/api"
import { relativeReviewDay } from "./dashboard-data"

export function SessionReviewSchedule({ sessionID }: { sessionID: number }) {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  const { data: settings } = useUserSettings()
  const schedule = useQuery({
    queryKey: dashboardKey(userId, `review-session-${sessionID}`),
    queryFn: ({ signal }) =>
      client.get<Pick<QuickStats, "next_due_at">>(
        `/api/langportal/dashboard/quick-stats?review_session_id=${sessionID}`,
        { signal },
      ),
    enabled: !!isSignedIn && !!userId,
    retry: false,
  })
  const day = relativeReviewDay(schedule.data?.next_due_at, settings?.timezone)
  return day ? <p className="mt-2">Next review for this set: {day}.</p> : null
}
