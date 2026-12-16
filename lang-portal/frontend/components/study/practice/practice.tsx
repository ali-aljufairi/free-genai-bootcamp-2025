"use client"

import Link from "next/link"
import { useRef, useState } from "react"
import { ArrowLeft, LoaderCircle } from "lucide-react"
import { useAuth } from "@clerk/nextjs"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"
import { useStudySound } from "@/components/study/sound-toggle"
import { useUserSettings } from "@/hooks/api/useUserSettings"
import { useApiClient } from "@/hooks/useApiClient"
import { useStudySessionRestartGuard } from "@/hooks/use-study-session-restart-guard"
import { createApiService } from "@/services/api"
import { SessionRestartDialog } from "../shared/session-restart-dialog"
import { type Preferences, configure, initialPreferences, remember } from "./preferences"
import { begin, save, SessionContentError, subjects, type Subject, type Session } from "./session"
import { Setup } from "./setup"
import { Question } from "./question"
import { Results } from "./results"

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
  const [editing, setEditing] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const [active, setActive] = useState(draft)
  const inFlight = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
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
    onError: () => play("error"),
    onSuccess: (run, options) => {
      play("start")
      if (!review && !courses) remember(subject, options, true, userId)
      setSession(run)
      setActive(options)
      guard.rememberActiveSession(options)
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

  function resume() {
    setEditing(false)
    setDraft(active)
    start.reset()
  }

  const signature = (options: Preferences) => JSON.stringify(configure(subject, options, review))
  const guard = useStudySessionRestartGuard({
    getCurrentSignature: () => signature(draft),
    getConfigSignature: signature,
    restoreConfig: setDraft,
    onContinueCurrentSession: () => {
      if (signature(draft) === signature(active)) {
        setActive(draft)
        guard.rememberActiveSession(draft)
        if (!review && !courses) remember(subject, draft, true, userId)
      } else {
        setDraft(active)
      }
      setEditing(false)
    },
    onStartNewSession: launch,
  })

  function finish() {
    if (!session || inFlight.current || picks.length !== session.prompts.length) return
    inFlight.current = true
    submit.mutate(
      { run: session, answers: picks },
      { onSuccess: () => play("complete"), onError: () => play("error") },
    )
  }

  function reset() {
    start.reset()
    submit.reset()
    guard.clearActiveSession()
    setSession(null)
    setPicks([])
    setEditing(true)
    heading.current?.focus()
  }

  const current = session?.prompts[index]
  const related = current?.passage ? session?.prompts.filter((q) => q.passage === current.passage) : undefined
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
      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-1 mb-3 text-3xl font-bold tracking-tight outline-none sm:mb-7 sm:text-4xl"
      >
        {title}
      </h1>
      {editing || !session ? (
        <>
          <Setup
            subject={subject}
            review={review}
            courses={courses}
            draft={draft}
            pending={start.isPending}
            update={(changes) => {
              setDraft((prev) => ({ ...prev, ...changes }))
              start.reset()
            }}
            onResume={session ? resume : undefined}
            onStart={() =>
              guard.handleConfigStart({ hasActiveSession: Boolean(session), hasProgress: picks.length > 0 })
            }
            error={
              start.error instanceof SessionContentError
                ? start.error.message
                : start.error
                  ? "Couldn’t start this set. Check your connection and try again."
                  : undefined
            }
          />
          <SessionRestartDialog
            open={guard.showRestartDialog}
            onOpenChange={guard.setShowRestartDialog}
            title="Start a different set?"
            description="Starting over will discard your answers in this set."
            checkboxId="practice-restart"
            dontShowAgain={guard.dontShowRestartDialogAgain}
            onDontShowAgainChange={guard.setDontShowRestartDialogAgain}
            onKeepCurrent={guard.keepCurrentSession}
            onStartNew={guard.startNewSession}
            keepCurrentLabel="Keep this set"
            startNewLabel="Start over"
          />
        </>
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
        <Question
          key={session.id + "-" + index}
          prompt={session.prompts[index]}
          cards={subject === "words" || subject === "kanji"}
          index={index}
          total={session.prompts.length}
          target={active.timerDuration}
          passagePosition={
            related && related.length > 1
              ? { current: related.findIndex((q) => q.id === current?.id) + 1, total: related.length }
              : undefined
          }
          answer={picks[index]}
          onPick={(i) => setPicks((previous) => (previous.length === index ? [...previous, i] : previous))}
          onNext={() => {
            if (index + 1 === session.prompts.length) finish()
            else setIndex(index + 1)
          }}
          onSettings={() => setEditing(true)}
        />
      )}
    </div>
  )
}
