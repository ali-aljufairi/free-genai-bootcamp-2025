"use client"

import { useAuth } from "@clerk/nextjs"
import { queryOptions, useQuery } from "@tanstack/react-query"
import { ApiError } from "@/lib/api-client"
import { inlineReadings, useFuriganaMode } from "@/components/study/furigana"
import { learningSummary } from "@/lib/learning-summary"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import {
  isCount,
  normalizeActivities,
  normalizeDates,
  normalizeStats,
} from "@/components/dashboard/dashboard-data"

type DashboardApi = ReturnType<typeof createApiService>["dashboard"]

function useDashboardQuery<T>(key: string, load: (api: DashboardApi) => Promise<T>) {
  const { isLoaded, isSignedIn, userId } = useAuth()
  const client = useApiClient()

  return useQuery({
    queryKey: ["dashboard", userId, key],
    queryFn: () => load(createApiService(client).dashboard),
    enabled: isLoaded && isSignedIn && !!userId,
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
  return useDashboardQuery("quick-stats", async (api) => normalizeStats(await api.getQuickStats()))
}

export function useStudyProgress() {
  return useDashboardQuery("study-progress", async (api) => {
    const progress = await api.getStudyProgress()
    if (
      !isCount(progress.total_words_studied) ||
      !isCount(progress.total_available_words) ||
      progress.total_words_studied > progress.total_available_words
    ) {
      throw new Error("Invalid vocabulary progress")
    }
    return progress
  })
}

export function useActivityDates() {
  return useDashboardQuery("activity-dates", async (api) => normalizeDates(await api.getActivityDates()))
}

export function useRecentActivities(limit = 10) {
  return useDashboardQuery(`recent-activities-${limit}`, async (api) =>
    normalizeActivities(await api.getRecentActivities(limit)),
  )
}
