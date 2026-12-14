"use client"

import { ReadingText } from "../furigana"
import { Translation } from "@/components/study/translation"
import { useEffect, useState } from "react"
import { Captions, Loader2, PhoneOff } from "lucide-react"
import { useCompanionStudyStore } from "@/stores/companion-study-store"
import { MAX_RECONNECT_ATTEMPTS } from "./constants"
import { FluidVisualization } from "./fluid-visualization"
import { TranscriptView } from "./transcript-view"
import type { AssistantConfig, CallStatus, TranscriptMessage } from "./types"

interface ActivePanelProps {
  assistant: AssistantConfig
  callStatus: CallStatus
  startedAt: number | null
  reconnectAttempts: number
  level: number
  transcriptMessages: TranscriptMessage[]
  onEndCall: () => void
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
  reconnectAttempts,
  level,
  transcriptMessages,
  onEndCall,
}: ActivePanelProps) {
  const { showTranscription, setShowTranscription } = useCompanionStudyStore()
  const connecting = callStatus === "connecting"
  const ending = callStatus === "finishing" || callStatus === "ended"
  const status = ending
    ? "Call ended"
    : reconnectAttempts
      ? `Reconnecting… ${reconnectAttempts} of ${MAX_RECONNECT_ATTEMPTS}`
      : connecting
        ? "Connecting…"
        : callStatus === "speaking"
          ? "Your partner is speaking"
          : callStatus === "listening"
            ? "Listening to you"
            : "Connected"

  return (
    <div className="grid gap-5 border-y border-border md:grid-cols-[43%_1fr] md:gap-10">
      <div className="flex min-w-0 flex-col items-center justify-center gap-3 bg-[var(--blue)] p-5 text-center text-[var(--paper)] md:gap-6 md:p-8">
        <div className="flex w-full items-center justify-between gap-3 text-base">
          <h2 className="font-semibold">{assistant.name}</h2>
          {startedAt && !ending && <Duration startedAt={startedAt} />}
        </div>
        <FluidVisualization
          connecting={connecting || ending}
          speaking={callStatus === "speaking"}
          level={level}
        />
        <p role="status" className="text-xl font-semibold tracking-tight sm:text-2xl">
          {status}
        </p>
        <button
          type="button"
          className="action w-full bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--ice)] focus-visible:outline-white"
          disabled={ending}
          onClick={onEndCall}
        >
          {ending ? (
            <>
              Finishing… <Loader2 aria-hidden className="motion-safe:animate-spin" />
            </>
          ) : (
            <>
              {connecting && !startedAt ? "Cancel call" : "End call"} <PhoneOff aria-hidden />
            </>
          )}
        </button>
      </div>
      <div className="min-w-0 pb-6 md:py-6 md:pr-4">
        <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-border pb-1">
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Live transcript</h2>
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
          <TranscriptView transcriptMessages={transcriptMessages} />
        ) : (
          <div className="py-6">
            <p className="text-sm text-muted-foreground">
              The transcript is hidden. It will still be saved when the call ends.
            </p>
            <p lang="ja" className="mt-6 text-2xl leading-relaxed font-semibold">
              <ReadingText text={assistant.example} />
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
