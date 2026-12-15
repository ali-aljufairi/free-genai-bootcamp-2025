import "server-only"
import * as z from "zod"
import {
  normalizeActivities,
  normalizeDates,
  normalizeProgress,
  normalizeStats,
} from "@/components/dashboard/dashboard-data"
import { activityLimit, dashboardProfilePath, type DashboardStart } from "@/lib/dashboard-start"
import { wardrobe } from "@/lib/wardrobe"
import { serviceUrl } from "./service-url"
import { getSession } from "./session"

// Strip fields from older profile responses that don't support the dashboard view.
const profile = z.object({
  user: z.object({ display_name: z.string().nullable() }),
  settings: z.object({
    user_id: z.int().positive(),
    current_jlpt_level: z.int().min(1).max(5),
    daily_review_target: z.int().positive(),
    hide_english: z.boolean(),
    ui_language: z.string(),
    timezone: z.string(),
    jlpt_level_assessed_at: z.string().nullish(),
    jlpt_level_assessment_method: z.string().nullish(),
  }),
})
const plan = z.object({
  plan: z.enum(["free", "basic", "pro"]),
  trial_ends_at: z.string().optional(),
  trial_used: z.boolean().optional(),
})

export async function loadDashboardStart(): Promise<DashboardStart | undefined> {
  const started = performance.now()
  const session = await getSession()
  if (!session) return
  // All reads share one deadline. Missing sections use their ordinary browser queries.
  const signal = AbortSignal.timeout(300)
  const token = await Promise.race([
    session.getToken().catch(() => null),
    new Promise<null>((resolve) => signal.addEventListener("abort", () => resolve(null), { once: true })),
  ])
  if (!token || signal.aborted) return

  async function read<Input, Output>(path: string, parse: (value: Input) => Output) {
    try {
      const response = await fetch(serviceUrl("langportal", path), {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        redirect: "error",
        signal,
      })
      if (response.ok) return parse(await response.json())
      await response.body?.cancel()
    } catch {
      // A slow or invalid response must not take down the rest of the dashboard.
    }
  }
  const [account, subscription, rewards, stats, progress, calendar, recent] = await Promise.all([
    read(dashboardProfilePath, profile.parse),
    read("/api/langportal/subscription/plan", plan.parse),
    read("/api/langportal/mochi", wardrobe.parse),
    read("/api/langportal/dashboard/quick-stats", normalizeStats),
    read("/api/langportal/dashboard/study_progress", normalizeProgress),
    read("/api/langportal/dashboard/activity_dates", normalizeDates),
    read(`/api/langportal/dashboard/recent_activities?limit=${activityLimit}`, normalizeActivities),
  ])
  return {
    owner: session.userId,
    fetchedAt: Date.now(),
    prepareMs: Math.round(performance.now() - started),
    profile: account,
    plan: subscription,
    rewards,
    stats,
    progress,
    calendar,
    recent,
  }
}
