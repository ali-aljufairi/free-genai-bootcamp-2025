"use client"

import { useAuth } from "@clerk/nextjs"
import { useQueries, useQuery } from "@tanstack/react-query"
import { ApiError } from "@/lib/api-client"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import {
  historySubjects,
  isCount,
  normalizeActivities,
  normalizeDates,
  normalizeStats,
  sessionSummary,
  withResults,
  type HistorySession,
} from "@/components/dashboard/dashboard-data"
import type { RecentActivity } from "@/types/api"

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

export function useSessionScores(items: RecentActivity[] | undefined, limit: number) {
  const { isSignedIn, userId } = useAuth()
  const client = useApiClient()
  const subjects = historySubjects(items)
  const queries = useQueries({
    queries: subjects.map((subject) => ({
      queryKey: ["dashboard", userId, "scores", subject, limit],
      enabled: !!isSignedIn && !!userId,
      retry: false,
      staleTime: 30_000,
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const history = await client.get<{ sessions: HistorySession[] }>(
          `/api/langportal/${subject}/history?page=1&pageSize=${limit}`,
          { signal },
        )
        return history.sessions.map((session) => sessionSummary(subject, session))
      },
    })),
  })
  return {
    items:
      items &&
      withResults(
        items,
        queries.flatMap((query) => query.data ?? []),
      ),
    queries: queries.map((query, i) => ({ label: `${subjects[i]} scores`, query })),
  }
}
