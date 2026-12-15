const knownPages = new Set([
  "/",
  "/business-info",
  "/dashboard",
  "/dashboard/learning",
  "/grammar",
  "/groups",
  "/learn",
  "/onboarding",
  "/pricing",
  "/privacy",
  "/terms",
  "/vocabulary",
  "/settings",
  "/settings/learning",
  "/settings/billing",
  "/settings/practice",
  "/srs-review",
  "/srs-review/grammar",
  "/srs-review/kanji",
  "/srs-review/reading",
  "/srs-review/vocabulary",
  "/study",
  "/study/clips",
  "/study/courses",
  "/study/flashcards",
  "/study/flashcards/kanji",
  "/study/flashcards/words",
  "/study/grammar",
  "/study/kanji",
  "/study/reading",
  "/study/word-builder",
  "/study/words",
])

// Paths can contain session IDs, course identifiers and authentication redirects.
// Only fixed labels cross the telemetry boundary.
export function pageLabel(pathname: string) {
  if (knownPages.has(pathname)) return pathname
  if (pathname.startsWith("/grammar/")) return "/grammar/[id]"
  if (pathname.startsWith("/learn/")) return "/learn/[course]"
  if (/^\/sign-(in|up)(\/|$)/.test(pathname) || pathname === "/sso-callback") return "/auth"
  const match = /^\/study\/(agent|chat|companion-study|drawing|quiz|speech)\/[^/]+$/.exec(pathname)
  return match ? `/study/${match[1]}/[id]` : "/other"
}

export type StartupStage = "shell_mounted" | "session_ready" | "chat_input_ready"

export function documentLoad(timing?: PerformanceNavigationTiming) {
  if (!timing) return "unknown"
  if ("deliveryType" in timing && timing.deliveryType === "navigational-prefetch") return "prefetch"
  if (timing.type === "reload") return "reload"
  if (timing.type === "back_forward") return "history"
  return timing.type === "navigate" ? "navigate" : "unknown"
}

export function pageTimings() {
  let documentPath: string | undefined
  const recorded = new Set<StartupStage>()
  let pending: { pathname: string; start: number; kind: "pageload" | "navigation" } | undefined
  return {
    start(pathname: string, at: number, kind: "pageload" | "navigation") {
      documentPath = kind === "pageload" ? pathname : undefined
      pending = { pathname, start: at, kind }
    },
    cancel() {
      documentPath = undefined
      pending = undefined
    },
    milestone(pathname: string, stage: StartupStage, now: number) {
      if (pathname !== documentPath || recorded.has(stage)) return
      recorded.add(stage)
      return { ms: Math.round(now), page: pageLabel(pathname) }
    },
    finish(pathname: string, now: number) {
      if (!pending || pending.pathname !== pathname) return
      const { start, kind } = pending
      pending = undefined
      const ms = Math.round(now - start)
      if (ms < 0) return
      return { ms, attributes: { page: pageLabel(pathname), kind, over_budget: ms > 600 } }
    },
  }
}

export const currentPage = pageTimings()
