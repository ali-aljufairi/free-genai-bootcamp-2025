"use client"

import { useEffect, useState } from "react"
import { useAuth, useSession } from "@clerk/nextjs"
import { useIsFetching } from "@tanstack/react-query"
import { usePathname } from "next/navigation"
import { metrics } from "@sentry/nextjs"
import { currentPage, documentLoad, type StartupStage } from "@/lib/page-performance"
import type { LearnerStart, StartupStatus } from "@/lib/learner-start"

// These first-document milestones are independent. An already-prepared page can
// become interactive before Clerk finishes loading its browser session.
export function useStartupTiming(stage: StartupStage, ready: boolean) {
  const pathname = usePathname()
  useEffect(() => {
    if (!ready || document.hidden || location.pathname !== pathname) return
    const mark = currentPage.milestone(pathname, stage, performance.now())
    if (mark)
      metrics.distribution(`sorami.${stage}`, mark.ms, {
        unit: "millisecond",
        attributes: { page: mark.page },
      })
  }, [stage, ready, pathname])
}

// Ignore speculative prefetches and background refreshes of data already on screen.
export function PageTiming({
  prepared,
  startupStatus,
}: {
  prepared?: LearnerStart
  startupStatus: StartupStatus
}) {
  const [startup] = useState(startupStatus)
  const session = useSession()
  useStartupTiming("shell_mounted", true)
  useStartupTiming("session_ready", session.isLoaded)
  const [initial] = useState(() => {
    if (!prepared) return
    const { profile, plan, rewards, stats, progress, calendar, recent } = prepared
    const reads = [profile, plan, rewards, stats, progress, calendar, recent].filter(Boolean).length
    return {
      reads,
      shellReads: [profile, plan, rewards].filter(Boolean).length,
      prepareMs: prepared.prepareMs,
    }
  })
  const pathname = usePathname()
  const { isLoaded } = useAuth()
  const loading =
    useIsFetching({ type: "active", predicate: (query) => query.state.status === "pending" }) > 0
  useEffect(() => {
    if (!isLoaded || loading) return
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (document.hidden || location.pathname !== pathname) return
        const sample = currentPage.finish(pathname, performance.now())
        if (!sample) return
        const direct = sample.attributes.kind === "pageload"
        const timing = direct
          ? (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)
          : undefined
        const attributes = {
          ...sample.attributes,
          ...(direct && { startup, document_load: documentLoad(timing) }),
          ...(direct && pathname === "/dashboard" && { dashboard_reads: String(initial?.reads ?? 0) }),
        }
        metrics.distribution("sorami.page_data_ready", sample.ms, { unit: "millisecond", attributes })
        if (!direct) return
        if (timing && timing.responseStart > 0) {
          metrics.distribution("sorami.document_ttfb", Math.round(timing.responseStart), {
            unit: "millisecond",
            attributes: { page: attributes.page },
          })
        }
        if (initial && pathname !== "/dashboard") {
          metrics.distribution("sorami.learner_prepare", initial.prepareMs, {
            unit: "millisecond",
            attributes: { page: attributes.page, shell_reads: String(initial.shellReads) },
          })
        }
        if (initial && pathname === "/dashboard") {
          metrics.distribution("sorami.dashboard_prepare", initial.prepareMs, {
            unit: "millisecond",
            attributes: { dashboard_reads: String(initial.reads) },
          })
        }
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [isLoaded, loading, pathname, initial, startup])
  return null
}
