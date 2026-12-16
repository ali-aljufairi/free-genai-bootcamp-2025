import type { ReactNode } from "react"

export interface CompanionStudyProps {
  onComplete: () => void
  usageInline?: ReactNode
}

export type CallStatus = "idle" | "connecting" | "active" | "speaking" | "listening" | "finishing"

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
