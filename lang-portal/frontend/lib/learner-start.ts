import type { QueryClient } from "@tanstack/react-query"
import type { UserSettings } from "@/hooks/api/useUserSettings"
import type {
  ActivityDatesResponse,
  ClipLibrary,
  QuickStats,
  RecentActivitiesResponse,
  StudyProgress,
} from "@/types/api"
import type { Rewards } from "./wardrobe"
import type { Plan } from "@/hooks/api/usePlan"

export const activityLimit = 20
export const planStreamTimeoutMs = 1500
export const dashboardProfilePath = "/api/langportal/users/me?view=dashboard"
export const dashboardNameKey = (userId: string | null | undefined) =>
  ["user", "dashboard-name", userId] as const
export const settingsKey = (userId: string | null | undefined) => ["user", "settings", userId] as const
export const planKey = (userId: string | null | undefined) => ["user", "plan", userId] as const
export const mochiKey = (userId: string | null | undefined) => ["mochi", userId] as const
export const clipLibraryKey = (userId: string) => ["clips", userId, "library"] as const
export const dashboardKey = (userId: string | null | undefined, key: string) =>
  ["dashboard", userId, key] as const

export type StartupFailure = "session_timeout" | "no_session" | "token_timeout" | "no_token"
export type StartupStatus =
  | StartupFailure
  | "skipped"
  | "discarded"
  | "read_timeout"
  | "pending_plan"
  | "prepared"

export type LearnerStart = {
  timedOut: boolean
  owner: string
  fetchedAt: number
  prepareMs: number
  profile?: { user: { display_name: string | null }; settings: UserSettings }
  plan?: Plan
  pendingPlan?: Promise<Plan | undefined>
  rewards?: Rewards
  clips?: ClipLibrary
  stats?: QuickStats
  progress?: StudyProgress
  calendar?: ActivityDatesResponse
  recent?: RecentActivitiesResponse
}

// Seed a new account's query client before any observers in the shell subscribe.
export function seedLearner(client: QueryClient, userId: string, data: LearnerStart) {
  if (data.owner !== userId) return
  const at = { updatedAt: Math.min(Date.now(), data.fetchedAt) }
  if (data.profile) {
    client.setQueryData(dashboardNameKey(userId), data.profile.user.display_name, at)
    client.setQueryData(settingsKey(userId), data.profile.settings, at)
  }
  if (data.plan) client.setQueryData(planKey(userId), data.plan, at)
  if (data.rewards) client.setQueryData(mochiKey(userId), data.rewards, at)
  if (data.clips) client.setQueryData(clipLibraryKey(userId), data.clips, at)
  if (data.stats)
    client.setQueryData(dashboardKey(userId, "quick-stats"), { ...data.stats, calendar: data.calendar }, at)
  if (data.progress) client.setQueryData(dashboardKey(userId, "study-progress"), data.progress, at)
  if (data.calendar && !data.stats)
    client.setQueryData(dashboardKey(userId, "activity-dates"), data.calendar, at)
  if (data.recent)
    client.setQueryData(dashboardKey(userId, `recent-activities-${activityLimit}`), data.recent, at)
}
