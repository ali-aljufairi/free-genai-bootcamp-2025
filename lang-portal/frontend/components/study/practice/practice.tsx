"use client"

import Link from "next/link"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import * as z from "zod"
import { ArrowLeft, LoaderCircle } from "lucide-react"
import { useAuth } from "@clerk/nextjs"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"
import { useStudySound } from "@/components/study/sound-toggle"
import { useUserSettings } from "@/hooks/api/useUserSettings"
import { useApiClient } from "@/hooks/useApiClient"
import { useStudyPreference } from "@/stores/study-preferences"
import { createApiService } from "@/services/api"
import { SessionRestartDialog } from "../shared/session-restart-dialog"
import { type Preferences, configure, initialPreferences, remember } from "./preferences"
import { begin, save, SessionContentError, subjects, type Subject, type Session } from "./session"
import { Setup } from "./setup"
import { Question } from "./question"
import { Results } from "./results"
import { SettingsTimer } from "./settings-timer"
import styles from "./settings-layout.module.css"

interface Props {
  subject: Subject
  review?: boolean
  courses?: boolean
}

export function Practice({ subject, review = false, courses = false }: Props) {
  const { isLoaded, userId } = useAuth()
  const settings = useUserSettings()
  const content =
    isLoaded && userId && !settings.isLoading ? (
      <PracticeSession
        key={userId}
        userId={userId}
        profileLevel={settings.data?.current_jlpt_level}
        subject={subject}
        review={review}
        courses={courses}
      />
    ) : (
      <p role="status">Loading practice…</p>
    )

  if (courses) return content
  return <SubscriptionGate feature={subjects[subject].title}>{content}</SubscriptionGate>
}

function PracticeSession({
  subject,
  review,
  courses,
  profileLevel = 5,
  userId,
}: Required<Props> & { profileLevel?: number; userId: string }) {
  const play = useStudySound()
  const api = createApiService(useApiClient())
  const cache = useQueryClient()
  const [draft, setDraft] = useState(() => initialPreferences(subject, review, profileLevel, userId))
  const [editing, setEditing] = useState(false)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [skipWarning, setSkipWarning] = useState(false)
  const [warnBeforeRestart, setWarnBeforeRestart] = useStudyPreference(
    "warn-before-restart",
    z.boolean(),
    true,
  )
  const [session, setSession] = useState<Session | null>(null)
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const [active, setActive] = useState(draft)
  const inFlight = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const question = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef(false)
  const title = courses ? "Course vocabulary" : subjects[subject].title + (review ? " review" : "")

  const submit = useMutation({
    mutationFn: ({ run, answers }: { run: Session; answers: number[] }) => save(api, run, answers),
    retry: false,
    onSuccess: () => {
      heading.current?.focus()
      for (const key of ["dashboard", "mochi", "words", "kanji", "grammar", "reading", "flashcards"]) {
        void cache.invalidateQueries({ queryKey: [key] })
      }
    },
    onSettled: () => {
      inFlight.current = false
    },
  })

  const start = useMutation({
    mutationFn: (options: Preferences) => begin(api, configure(subject, options, review)),
    retry: false,
    onSuccess: (run, options) => {
      if (!review && !courses) remember(subject, options, true, userId)
      setSession(run)
      setActive(options)
      setIndex(0)
      setPicks([])
      setEditing(false)
      submit.reset()
    },
    onSettled: () => {
      inFlight.current = false
    },
  })

  function launch() {
    if (inFlight.current) return
    inFlight.current = true
    start.mutate(draft)
  }

  const resume = useCallback(() => {
    if (inFlight.current) return
    restoreFocus.current = true
    setEditing(false)
    setDraft(active)
    start.reset()
  }, [active, start.reset])

  useLayoutEffect(() => {
    if (editing || !restoreFocus.current) return
    restoreFocus.current = false
    question.current?.querySelector<HTMLButtonElement>('[aria-label="Practice settings"]')?.focus()
  }, [editing])

  useEffect(() => {
    if (!editing || confirmRestart) return
    function keydown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        (event.target instanceof Element && event.target.closest('[role="dialog"], [role="alertdialog"]'))
      )
        return
      if (event.key === "Escape") {
        event.preventDefault()
        resume()
      } else if (!event.metaKey && !event.ctrlKey && !event.altKey && /^[1-9]$/.test(event.key)) {
        // The question listens for number shortcuts on window.
        if (!(
          event.target instanceof Element &&
          event.target.closest("input, select, textarea, [contenteditable]")
        )) {
          event.preventDefault()
        }
      }
    }
    document.addEventListener("keydown", keydown)
    return () => document.removeEventListener("keydown", keydown)
  }, [confirmRestart, editing, resume])

  function update(changes: Partial<Preferences>) {
    setDraft((previous) => ({ ...previous, ...changes }))
    if (editing && changes.timerDuration !== undefined) {
      const options = { ...active, timerDuration: changes.timerDuration }
      setActive(options)
      if (!review && !courses) remember(subject, options, true, userId)
    }
    start.reset()
  }

  function closeRestart(open: boolean) {
    setConfirmRestart(open)
    if (!open) setSkipWarning(false)
  }

  function resolveRestart(proceed: boolean) {
    if (skipWarning) setWarnBeforeRestart(false)
    closeRestart(false)
    if (proceed) launch()
    else resume()
  }

  function finish() {
    if (!session || inFlight.current || picks.length !== session.prompts.length) return
    inFlight.current = true
    submit.mutate({ run: session, answers: picks }, { onSuccess: () => play("complete") })
  }

  function reset() {
    start.reset()
    submit.reset()
    setSession(null)
    setPicks([])
    setEditing(false)
    heading.current?.focus()
  }

  const current = session?.prompts[index]
  const related = current?.passage ? session?.prompts.filter((q) => q.passage === current.passage) : undefined
  const setupError =
    start.error instanceof SessionContentError
      ? start.error.message
      : start.error
        ? "Couldn’t start this set. Check your connection and try again."
        : undefined
  const expired = submit.error && "status" in submit.error && submit.error.status === 409
  return (
    <div className="mx-auto max-w-5xl">
      <Link
        href={review ? "/srs-review" : "/study"}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        {review ? "All reviews" : "Study activities"}
      </Link>
      <div className="mt-1 mb-3 flex items-center justify-between gap-2 sm:mb-7">
        <h1
          ref={heading}
          tabIndex={-1}
          className="min-w-0 flex-1 text-3xl font-bold tracking-tight outline-none sm:text-4xl"
        >
          {title}
        </h1>
        {session && !submit.data && !submit.isPending && !submit.isError && picks[index] === undefined && (
          <SettingsTimer key={session.id + "-" + index} target={active.timerDuration} paused={editing} />
        )}
      </div>
      {!session ? (
        <Setup
          subject={subject}
          review={review}
          courses={courses}
          draft={draft}
          pending={start.isPending}
          update={update}
          onStart={launch}
          error={setupError}
        />
      ) : submit.isPending ? (
        <p role="status" className="flex items-center gap-3 border-t border-border py-8">
          <LoaderCircle className="size-5 animate-spin" />
          {submit.isPaused ? "Offline. Saving when you reconnect…" : "Saving your answers…"}
        </p>
      ) : submit.isError ? (
        <section className="space-y-4 border-t border-border py-8">
          <p role="alert">
            {expired
              ? "This set can no longer be submitted. Check your dashboard before starting another."
              : "We couldn’t confirm the save. Your answers are still here."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:justify-start">
            {expired ? (
              <Link href="/dashboard" className="action w-full justify-center sm:w-auto">
                Open dashboard
              </Link>
            ) : (
              <button type="button" className="action w-full justify-center sm:w-auto" onClick={finish}>
                Retry save
              </button>
            )}
            <button type="button" onClick={reset} className="min-h-11 underline">
              Discard this set
            </button>
          </div>
        </section>
      ) : submit.data ? (
        <Results
          session={session}
          result={submit.data}
          review={review}
          reset={reset}
          start={() => {
            reset()
            launch()
          }}
        />
      ) : (
        <div className={editing ? styles.workspace : undefined}>
          <div ref={question} className={editing ? styles.paused : undefined} inert={editing}>
            <Question
              key={session.id + "-" + index}
              prompt={session.prompts[index]}
              cards={subject === "words" || subject === "kanji"}
              index={index}
              total={session.prompts.length}
              target={0}
              passagePosition={
                related && related.length > 1
                  ? { current: related.findIndex((q) => q.id === current?.id) + 1, total: related.length }
                  : undefined
              }
              answer={picks[index]}
              onPick={(i) => {
                if (!editing)
                  setPicks((previous) => (previous.length === index ? [...previous, i] : previous))
              }}
              onNext={() => {
                if (index + 1 === session.prompts.length) finish()
                else setIndex(index + 1)
              }}
              onSettings={() => setEditing(true)}
            />
          </div>
          {editing && (
            <Setup
              subject={subject}
              review={review}
              courses={courses}
              draft={draft}
              pending={start.isPending}
              update={update}
              onStart={() => {
                if (picks.length && warnBeforeRestart) setConfirmRestart(true)
                else launch()
              }}
              panel={{ answered: picks.length, total: session.prompts.length, onResume: resume }}
              error={setupError}
            />
          )}
          <SessionRestartDialog
            open={confirmRestart}
            onOpenChange={closeRestart}
            title="Start a new set?"
            description="Starting a new set discards your answers in this set."
            checkboxId="practice-restart"
            dontShowAgain={skipWarning}
            onDontShowAgainChange={setSkipWarning}
            onKeepCurrent={() => resolveRestart(false)}
            onStartNew={() => resolveRestart(true)}
            keepCurrentLabel="Keep this set"
            startNewLabel="Start over"
          />
        </div>
      )}
    </div>
  )
}
