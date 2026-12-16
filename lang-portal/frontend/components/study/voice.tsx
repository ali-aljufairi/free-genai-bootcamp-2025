"use client"

import { createContext, useContext, type ReactNode } from "react"
import { z } from "zod"
import { useSubscription } from "@/components/subscription/subscription-gate"
import { useStudyPreference } from "@/stores/study-preferences"

const Voice = createContext<readonly [boolean, (enabled: boolean) => boolean] | null>(null)
const enabled = z.boolean()

export function VoiceProvider({ children }: { children: ReactNode }) {
  const { hasActiveSubscription, isLoaded } = useSubscription()
  const preference = useStudyPreference("openai-voice", enabled, false)
  return <Voice value={isLoaded && hasActiveSubscription ? preference : null}>{children}</Voice>
}

export function useVoice() {
  return useContext(Voice)
}
