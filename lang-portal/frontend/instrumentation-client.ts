import * as Sentry from "@sentry/nextjs"
import posthog from "posthog-js"
import { POSTHOG_ENABLED, POSTHOG_HOST, POSTHOG_KEY, POSTHOG_UI_HOST } from "@/lib/posthog"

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

if (typeof window !== "undefined" && POSTHOG_ENABLED) {
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    ...(POSTHOG_UI_HOST ? { ui_host: POSTHOG_UI_HOST } : {}),
    defaults: "2026-01-30",
  })
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
