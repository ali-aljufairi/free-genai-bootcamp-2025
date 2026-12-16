"use client"

import { useLessonTopic } from "@/components/coach/lesson-context"
import Link from "next/link"
import { useLayoutEffect, useRef } from "react"
import { ArrowLeft } from "lucide-react"
import { useCompanionStudyStore } from "@/stores/companion-study-store"
import { ASSISTANTS } from "./companion-study/constants"
import { ActivePanel } from "./companion-study/active-panel"
import { IdlePanel } from "./companion-study/idle-panel"
import { useCompanionCallSession } from "./companion-study/use-companion-call-session"
import type { CompanionStudyProps } from "./companion-study/types"

export function CompanionStudy({ onComplete, usageInline }: CompanionStudyProps) {
  const { selectedAssistant, setSelectedAssistant } = useCompanionStudyStore()
  const assistant =
    Object.values(ASSISTANTS).find((option) => option.id === selectedAssistant) ?? ASSISTANTS.casual
  const call = useCompanionCallSession(onComplete)
  const idle = call.callStatus === "idle"
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    if (!idle) heading.current?.focus()
  }, [idle])
  useLessonTopic(idle ? assistant.name + " · " + assistant.example : undefined)
  const backClass = "grid size-11 place-items-center text-primary hover:bg-muted"

  return (
    <section className="mx-auto max-w-5xl">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
        <div className="flex items-center gap-4">
          {idle || call.retrySave ? (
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
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-tight sm:text-3xl">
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
          level={call.level}
          transcriptMessages={call.transcriptMessages}
          onEndCall={call.endCall}
          retrySave={call.retrySave}
          onLeave={onComplete}
        />
      )}
    </section>
  )
}
