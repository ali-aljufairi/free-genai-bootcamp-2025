import * as Sentry from "@sentry/nextjs"
import { currentPage } from "@/lib/page-performance"

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  tracesSampleRate: 0.1,

  debug: false,

  enabled: process.env.NODE_ENV === "development" || process.env.NODE_ENV === "production",

  environment: process.env.NODE_ENV || "development",

  ignoreErrors: [/Failed to fetch dynamically imported module/, /Loading chunk/, /ChunkLoadError/],

  beforeSend(event) {
    if (process.env.NODE_ENV === "development") {
      if (event.exception && event.exception.values) {
        const exception = event.exception.values[0]
        if (exception.value && exception.value.includes("console.error")) {
          return null
        }
      }
    }

    return event
  },
})

if (!document.hidden) currentPage.start(location.pathname, 0, "pageload")
document.addEventListener("visibilitychange", () => {
  if (document.hidden) currentPage.cancel()
})

export function onRouterTransitionStart(href: string, navigationType: string) {
  Sentry.captureRouterTransitionStart(href, navigationType)
  if (document.hidden) return
  let target: URL
  try {
    target = new URL(href, location.href)
  } catch {
    return
  }
  if (target.origin !== location.origin || target.pathname === location.pathname) return
  currentPage.start(target.pathname, performance.now(), "navigation")
}
