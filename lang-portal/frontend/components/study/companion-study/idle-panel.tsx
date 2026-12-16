"use client"

import { useLayoutEffect, useRef } from "react"
import { Translation } from "@/components/study/translation"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { Check, Loader2, PhoneCall } from "lucide-react"
import { ASSISTANTS } from "./constants"
import type { AssistantConfig } from "./types"

interface IdlePanelProps {
  assistant: AssistantConfig
  isVapiInitialized: boolean
  error: string | null
  onAssistantChange: (assistantId: string) => void
  onStartCall: (assistantId: string) => Promise<void>
}

export function IdlePanel({
  assistant,
  isVapiInitialized,
  error,
  onAssistantChange,
  onStartCall,
}: IdlePanelProps) {
  const start = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (error) start.current?.focus()
  }, [error])
  return (
    <div className="grid gap-5 border-y border-border md:grid-cols-[43%_1fr] md:gap-10">
      <div className="flex min-w-0 items-center justify-between gap-2 bg-[var(--blue)] px-4 py-5 text-[var(--paper)] sm:px-7 md:flex-col-reverse md:justify-center md:gap-6 md:py-9 md:text-center">
        <div className="min-w-0" aria-live="polite">
          <p className="text-sm font-semibold sm:text-base">Try saying</p>
          <p
            className="my-2 text-xl leading-relaxed font-semibold text-pretty sm:text-2xl lg:text-3xl"
            lang="ja"
          >
            {assistant.example}
          </p>
          <p className="text-sm sm:text-base">
            <Translation>{assistant.meaning}</Translation>
          </p>
        </div>
        <LearnerMochi
          pose="hello"
          alt=""
          width={250}
          height={222}
          className="w-[31%] max-w-40 shrink-0 md:w-[70%] md:max-w-60"
        />
      </div>
      <div className="min-w-0 pb-6 md:py-7 md:pr-4">
        <fieldset>
          <legend className="mb-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Choose a scenario
          </legend>
          {Object.values(ASSISTANTS).map((option) => (
            <label
              key={option.id}
              className="group flex min-h-14 cursor-pointer items-center justify-between gap-3 border-b border-border py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-primary sm:py-3.5"
            >
              <input
                className="peer sr-only"
                type="radio"
                name="scenario"
                value={option.id}
                checked={assistant.id === option.id}
                onChange={() => onAssistantChange(option.id)}
              />
              <span className="min-w-0 peer-checked:[&>strong]:text-primary peer-checked:[&>strong]:underline peer-checked:[&>strong]:decoration-2 peer-checked:[&>strong]:underline-offset-4">
                <strong className="block font-semibold group-hover:text-primary sm:text-lg">
                  {option.name}
                </strong>
                <span className="mt-1 block text-sm text-muted-foreground">{option.description}</span>
              </span>
              {assistant.id === option.id && <Check aria-hidden className="size-5 shrink-0 text-primary" />}
            </label>
          ))}
        </fieldset>
        {error && (
          <p role="alert" className="mt-4 text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <button
          ref={start}
          type="button"
          className="action mt-5 w-full"
          onClick={() => void onStartCall(assistant.id)}
          disabled={!isVapiInitialized}
        >
          {!isVapiInitialized && !error ? (
            <>
              Preparing call… <Loader2 aria-hidden className="motion-safe:animate-spin" />
            </>
          ) : (
            <>
              Start call <PhoneCall aria-hidden />
            </>
          )}
        </button>
        <p className="mt-3 text-sm text-muted-foreground">
          Talk to an AI partner using your microphone. Your transcript is saved when the call ends.
        </p>
      </div>
    </div>
  )
}
