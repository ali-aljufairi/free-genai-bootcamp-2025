"use client"

import { useUser } from "@clerk/nextjs"
import { useEffect } from "react"
import { POSTHOG_ENABLED, POSTHOG_HOST, POSTHOG_KEY, POSTHOG_UI_HOST } from "@/lib/posthog"

let ready: Promise<void> | undefined

export default function PostHogUserIdentity() {
  const { isLoaded, isSignedIn, user } = useUser()
  const userId = isSignedIn ? user?.id : undefined

  useEffect(() => {
    if (!POSTHOG_ENABLED || !isLoaded) return
    let cancelled = false

    async function syncIdentity() {
      const { default: posthog } = await import("posthog-js")
      if (cancelled) return

      ready ??= new Promise<void>((resolve) => {
        posthog.init(POSTHOG_KEY, {
          api_host: POSTHOG_HOST,
          ...(POSTHOG_UI_HOST ? { ui_host: POSTHOG_UI_HOST } : {}),
          defaults: "2026-01-30",
          loaded: () => resolve(),
        })
      }).catch((error) => {
        ready = undefined
        throw error
      })
      await ready
      if (cancelled || posthog.has_opted_out_capturing()) return

      const previous = posthog.get_property("$user_id")
      if (previous === userId) return
      if (previous) posthog.reset()
      if (userId) posthog.identify(userId)
    }

    void syncIdentity().catch(() => {
      // Analytics may be blocked. Keep the study session usable.
    })
    return () => {
      cancelled = true
    }
  }, [isLoaded, userId])

  return null
}
