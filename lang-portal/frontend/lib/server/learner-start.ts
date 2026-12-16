import "server-only"
import * as z from "zod"
import {
  normalizeActivities,
  normalizeOverview,
  normalizeProgress,
} from "@/components/dashboard/dashboard-data"
import {
  activityLimit,
  dashboardProfilePath,
  planStreamTimeoutMs,
  type LearnerStart,
  type StartupFailure,
} from "@/lib/learner-start"
import type { StartupScope } from "@/lib/startup-scope"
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

const count = z.int().nonnegative()
const library = z.object({
  pending: count.optional(),
  series: z.array(z.object({ title: z.string(), clips: count, due: count })),
  total: count,
  due: count,
})

export async function loadLearnerStart(scope: StartupScope): Promise<LearnerStart | StartupFailure> {
  const started = performance.now()
  // Bound the initial render, including authentication. Only the plan can finish in the stream.
  const signal = AbortSignal.timeout(scope === "dashboard" ? 500 : 300)
  const expired = new Promise<null>((resolve) =>
    signal.addEventListener("abort", () => resolve(null), { once: true }),
  )
  const session = await Promise.race([getSession(), expired])
  if (signal.aborted) return "session_timeout"
  if (!session) return "no_session"
  const token = await Promise.race([session.getToken().catch(() => null), expired])
  if (signal.aborted) return "token_timeout"
  if (!token) return "no_token"

  async function read<Input, Output>(path: string, parse: (value: Input) => Output, deadline = signal) {
    try {
      const response = await fetch(serviceUrl("langportal", path), {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        redirect: "error",
        signal: deadline,
      })
      if (response.ok) return parse(await response.json())
      await response.body?.cancel()
    } catch {
      // A slow or invalid response must not take down the rest of the page.
    }
  }
  const dashboard = scope === "dashboard"
  // Keep fast plans in the HTML. A cache miss should not stall unrelated sections.
  let subscription: Pick<LearnerStart, "plan"> | undefined
  const planRead = read(
    "/api/langportal/subscription/plan",
    plan.parse,
    AbortSignal.timeout(planStreamTimeoutMs),
  ).then((value) => {
    subscription = { plan: value }
    return value
  })
  const planBudget = new Promise<void>((resolve) => setTimeout(resolve, 100))
  const [account, rewards, summary, progress, recent, clips] = await Promise.all([
    read(dashboardProfilePath, profile.parse),
    read("/api/langportal/mochi", wardrobe.parse),
    dashboard || scope === "queues"
      ? read("/api/langportal/dashboard/quick-stats?include_calendar=1", normalizeOverview)
      : undefined,
    dashboard ? read("/api/langportal/dashboard/study_progress", normalizeProgress) : undefined,
    dashboard
      ? read(`/api/langportal/dashboard/recent_activities?limit=${activityLimit}`, normalizeActivities)
      : undefined,
    scope === "clips" ? read("/api/langportal/clips/library", library.parse) : undefined,
    Promise.race([planRead, planBudget, expired]),
  ])
  return {
    timedOut: signal.aborted,
    owner: session.userId,
    fetchedAt: Date.now(),
    prepareMs: Math.round(performance.now() - started),
    profile: account,
    ...(subscription ?? { pendingPlan: planRead }),
    rewards,
    ...summary,
    progress,
    recent,
    clips,
  }
}
