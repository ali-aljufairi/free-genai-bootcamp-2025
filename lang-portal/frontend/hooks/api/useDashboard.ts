"use client"

import { useEffect } from "react"
import { useAuth } from "@clerk/nextjs"
import { queryOptions, useQuery } from "@tanstack/react-query"
import { ApiError } from "@/lib/api-client"
import { dashboardKey } from "@/lib/learner-start"
import { inlineReadings, useFuriganaMode } from "@/components/study/furigana"
import { learningSummary } from "@/lib/learning-summary"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import {
  normalizeProgress,
  normalizeActivities,
  normalizeDates,
  normalizeOverview,
} from "@/components/dashboard/dashboard-data"

type DashboardApi = ReturnType<typeof createApiService>["dashboard"]

function useDashboardQuery<T>(key: string, load: (api: DashboardApi) => Promise<T>, enabled = true) {
  const { isLoaded, isSignedIn, userId } = useAuth()
  const client = useApiClient()

  return useQuery({
    queryKey: dashboardKey(userId, key),
    queryFn: () => load(createApiService(client).dashboard),
    enabled: enabled && isLoaded && isSignedIn && !!userId,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: (attempt, error) =>
      key === "activity-dates" &&
      attempt < 2 &&
      error instanceof ApiError &&
      (error.status === undefined || error.status >= 502),
    retryDelay: (attempt) => 300 * 2 ** attempt,
  })
}

export function useLearningHistoryQuery() {
  const client = useApiClient()
  const { userId } = useAuth()
  const readings = useFuriganaMode() !== "off"
  return queryOptions({
    queryKey: ["dashboard", userId, "learning", readings],
    queryFn: async ({ signal }) => {
      const raw = await client.get<{ furigana?: unknown; terms: unknown[] }>(
        `/api/langportal/dashboard/learning${readings ? "?furigana=1" : ""}`,
        { signal },
      )
      const data = learningSummary.parse(raw)
      const furigana =
        raw.terms.length === data.terms.length ? inlineReadings(raw.furigana, data.terms.length) : undefined
      return { ...data, furigana }
    },
    staleTime: 30_000,
    retry: false,
  })
}

export function useQuickStats() {
  const stats = useDashboardQuery("quick-stats", async (api) => {
    const { stats, calendar } = normalizeOverview(await api.getQuickStats())
    return { ...stats, calendar }
  })
  const { refetch } = stats
  const scheduled = stats.data?.next_review_at
  useEffect(() => {
    if (!scheduled) return
    const due = Date.parse(scheduled)
    if (!Number.isFinite(due)) return
    let timer: number
    function schedule() {
      const delay = due - Date.now() + 1000
      timer =
        delay > 2_147_483_647
          ? window.setTimeout(schedule, 2_147_483_647)
          : window.setTimeout(() => void refetch(), Math.max(0, delay))
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [scheduled, refetch])
  return stats
}

export function useStudyProgress() {
  return useDashboardQuery("study-progress", async (api) => normalizeProgress(await api.getStudyProgress()))
}

export function useActivityDates(summary: ReturnType<typeof useQuickStats>) {
  // Older API replicas and partial failures can still supply dates independently.
  const calendar = summary.data?.calendar
  const fallback = useDashboardQuery(
    "activity-dates",
    async (api) => normalizeDates(await api.getActivityDates()),
    !summary.isPending && !calendar,
  )
  return {
    data: calendar ?? fallback.data,
    isLoading: !calendar && (summary.isLoading || fallback.isLoading),
    isError: !calendar && fallback.isError,
    isPaused: !calendar && fallback.isPaused,
    isFetching: fallback.isFetching,
    refetch: fallback.refetch,
  }
}

export function useRecentActivities(limit = 10) {
  return useDashboardQuery(`recent-activities-${limit}`, async (api) =>
    normalizeActivities(await api.getRecentActivities(limit)),
  )
}
