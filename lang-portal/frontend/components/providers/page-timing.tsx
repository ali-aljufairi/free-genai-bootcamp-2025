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
  const [initialReads] = useState(() => {
    if (!dashboard) return 0
    const { profile, plan, rewards, stats, progress, calendar, recent } = dashboard
    return [profile, plan, rewards, stats, progress, calendar, recent].filter(Boolean).length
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
        if (sample)
          metrics.distribution("sorami.page_data_ready", sample.ms, {
            unit: "millisecond",
            attributes:
              sample.attributes.kind === "pageload" && pathname === "/dashboard"
                ? { ...sample.attributes, dashboard_reads: String(initialReads) }
                : sample.attributes,
          })
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [isLoaded, loading, pathname, initialReads])
  return null
}
