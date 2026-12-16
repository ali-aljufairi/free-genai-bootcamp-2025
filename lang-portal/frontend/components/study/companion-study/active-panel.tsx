"use client"

import { VoiceSaveRetry } from "@/components/study/voice-save-retry"
import { Translation } from "@/components/study/translation"
import { useEffect, useState } from "react"
import { Captions, Loader2, PhoneOff } from "lucide-react"
import { useCompanionStudyStore } from "@/stores/companion-study-store"
import { FluidVisualization } from "./fluid-visualization"
import { TranscriptView } from "./transcript-view"
import type { AssistantConfig, CallStatus, TranscriptMessage } from "./types"

interface ActivePanelProps {
  assistant: AssistantConfig
  callStatus: CallStatus
  startedAt: number | null
  level: number
  transcriptMessages: TranscriptMessage[]
  onEndCall: () => void
  retrySave?: () => void
  onLeave: () => void
}

function Duration({ startedAt }: { startedAt: number }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const interval = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000)
    return () => clearInterval(interval)
  }, [startedAt])
  return (
    <span role="timer" className="font-medium tabular-nums">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  )
}

export function ActivePanel({
  assistant,
  callStatus,
  startedAt,
  level,
  transcriptMessages,
  onEndCall,
  retrySave,
  onLeave,
}: ActivePanelProps) {
  const { showTranscription, setShowTranscription } = useCompanionStudyStore()
  const connecting = callStatus === "connecting"
  const ending = callStatus === "finishing"
  const status =
    connecting && startedAt
      ? "Reconnecting…"
      : connecting
        ? "Connecting…"
        : callStatus === "speaking"
          ? "Your partner is speaking"
          : callStatus === "listening"
            ? "Listening to you"
            : "Connected"

  return (
    <div className="grid gap-5 border-y border-border md:grid-cols-[43%_1fr] md:gap-10">
      {ending ? (
        <div className="flex flex-col justify-center gap-4 py-5 md:py-8">
          <h2 className="text-xl font-semibold">{assistant.name} · Call ended</h2>
          {retrySave ? (
            <VoiceSaveRetry retry={retrySave} leave={onLeave} />
          ) : (
            <p role="status" className="inline-flex items-center gap-2">
              <Loader2 aria-hidden className="size-5 motion-safe:animate-spin" /> Saving your conversation…
            </p>
          )}
        </div>
      ) : (
        <div className="flex min-w-0 flex-col items-center justify-center gap-3 bg-[var(--blue)] p-5 text-center text-[var(--paper)] md:gap-6 md:p-8">
          <div className="flex w-full items-center justify-between gap-3 text-base">
            <h2 className="font-semibold">{assistant.name}</h2>
            {startedAt && <Duration startedAt={startedAt} />}
          </div>
          <FluidVisualization connecting={connecting} speaking={callStatus === "speaking"} level={level} />
          <p role="status" className="text-xl font-semibold tracking-tight sm:text-2xl">
            {status}
          </p>
          <button
            type="button"
            className="action w-full bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--ice)] focus-visible:outline-white"
            onClick={onEndCall}
          >
            {connecting && !startedAt ? "Cancel call" : "End call"} <PhoneOff aria-hidden />
          </button>
        </div>
      )}
      <div className="min-w-0 pb-6 md:py-6 md:pr-4">
        <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-border pb-1">
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {ending ? "Transcript" : "Live transcript"}
          </h2>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline"
            aria-expanded={showTranscription}
            onClick={() => setShowTranscription(!showTranscription)}
          >
            <Captions aria-hidden className="size-5" />
            {showTranscription ? "Hide" : "Show"}
            <span className="sr-only"> transcript</span>
          </button>
        </div>
        {showTranscription ? (
          <TranscriptView transcriptMessages={transcriptMessages} ended={ending} />
        ) : (
          <div className="py-6">
            <p className="text-sm text-muted-foreground">
              {ending
                ? "The transcript is hidden."
                : "The transcript is hidden. It will still be saved when the call ends."}
            </p>
            <p lang="ja" className="mt-6 text-2xl leading-relaxed font-semibold">
              {assistant.example}
            </p>
            <p className="mt-2">
              <Translation>{assistant.meaning}</Translation>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
