"use client"

import { useEffect } from "react"
import { useAuth } from "@clerk/nextjs"
import { useIsFetching } from "@tanstack/react-query"
import { usePathname } from "next/navigation"
import { metrics } from "@sentry/nextjs"
import { currentPage } from "@/lib/page-performance"

// Ignore speculative prefetches and background refreshes of data already on screen.
export function PageTiming() {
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
            attributes: sample.attributes,
          })
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [isLoaded, loading, pathname])
  return null
}
