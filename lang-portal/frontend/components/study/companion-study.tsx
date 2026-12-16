"use client"

import { useLessonTopic } from "@/components/coach/lesson-context"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { useCompanionStudyStore } from "@/stores/companion-study-store"
import { ASSISTANTS } from "./companion-study/constants"
import { ActivePanel } from "./companion-study/active-panel"
import { IdlePanel } from "./companion-study/idle-panel"
import { useCompanionCallSession } from "./companion-study/use-companion-call-session"
import type { CompanionStudyProps } from "./companion-study/types"

export function CompanionStudy({ sessionId, onComplete, usageInline }: CompanionStudyProps) {
  const { selectedAssistant, setSelectedAssistant } = useCompanionStudyStore()
  const assistant =
    Object.values(ASSISTANTS).find((option) => option.id === selectedAssistant) ?? ASSISTANTS.casual
  const call = useCompanionCallSession({ sessionId, onComplete })
  const idle = call.callStatus === "idle"
  useLessonTopic(idle ? assistant.name + " · " + assistant.example : undefined)
  const backClass = "grid size-11 shrink-0 place-items-center text-primary hover:bg-muted"

  return (
    <section className="mx-auto max-w-5xl">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          {idle || call.callStatus === "ended" ? (
            <Link href="/study" aria-label="Study activities" className={backClass}>
              <ArrowLeft className="size-5" />
            </Link>
          ) : (
            <button
              type="button"
              aria-label="End call and return to study"
              onClick={call.endCall}
              className={backClass}
              disabled={call.callStatus === "finishing"}
            >
              <ArrowLeft className="size-5" />
            </button>
          )}
          <h1 className="min-w-0 text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">
            Conversation
          </h1>
        </div>
        {usageInline}
      </header>
      {idle ? (
        <IdlePanel
          assistant={assistant}
          isVapiInitialized={call.isVapiInitialized}
          error={call.error}
          onAssistantChange={setSelectedAssistant}
          onStartCall={call.startCall}
        />
      ) : (
        <ActivePanel
          assistant={assistant}
          callStatus={call.callStatus}
          startedAt={call.startedAt}
          reconnectAttempts={call.reconnectAttempts}
          level={call.level}
          transcriptMessages={call.transcriptMessages}
          onEndCall={call.endCall}
        />
      )}
    </section>
  )
}
