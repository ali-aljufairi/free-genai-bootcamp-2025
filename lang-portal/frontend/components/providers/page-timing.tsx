"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { useIsFetching } from "@tanstack/react-query"
import { usePathname } from "next/navigation"
import { metrics } from "@sentry/nextjs"
import { currentPage } from "@/lib/page-performance"
import type { DashboardStart } from "@/lib/dashboard-start"

// Ignore speculative prefetches and background refreshes of data already on screen.
export function PageTiming({ dashboard }: { dashboard?: DashboardStart }) {
  const [initial] = useState(() => {
    if (!dashboard) return
    const { profile, plan, rewards, stats, progress, calendar, recent } = dashboard
    const reads = [profile, plan, rewards, stats, progress, calendar, recent].filter(Boolean).length
    return { reads, prepareMs: dashboard.prepareMs }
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
        const attributes =
          direct && pathname === "/dashboard"
            ? { ...sample.attributes, dashboard_reads: String(initial?.reads ?? 0) }
            : sample.attributes
        metrics.distribution("sorami.page_data_ready", sample.ms, { unit: "millisecond", attributes })
        if (!direct) return
        const timing = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined
        if (timing && timing.responseStart > 0) {
          metrics.distribution("sorami.document_ttfb", Math.round(timing.responseStart), {
            unit: "millisecond",
            attributes: { page: attributes.page },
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
  }, [isLoaded, loading, pathname, initial])
  return null
}
