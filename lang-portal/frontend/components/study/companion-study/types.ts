import type { ReactNode } from "react"

export interface CompanionStudyProps {
  sessionId: string
  onComplete: () => void
  usageInline?: ReactNode
}

export type CallStatus = "idle" | "connecting" | "active" | "speaking" | "listening" | "finishing" | "ended"

export interface TranscriptMessage {
  id: string
  role: "user" | "assistant"
  text: string
  isPartial: boolean
}

export interface AssistantConfig {
  id: string
  name: string
  description: string
  example: string
  meaning: string
}
