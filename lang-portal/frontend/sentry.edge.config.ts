import * as Sentry from "@sentry/nextjs"

const sentryDsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN

Sentry.init({
  dsn: sentryDsn,

  tracesSampleRate: 0.1,

  debug: false,

  enabled: process.env.NODE_ENV === "development" || process.env.NODE_ENV === "production",

  environment: process.env.NODE_ENV || "development",
})
