"use client"

import Link from "next/link"
import { useRef, useState } from "react"
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react"
import { useAuth } from "@clerk/nextjs"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useStudySound } from "@/components/study/sound-toggle"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import type { ClipQuestionType, ClipQuizConfig, GrammarResult } from "@/types/api"
import { Question } from "../practice/question"
import { Results } from "../practice/results"
import type { Prompt } from "../practice/session"
import { MediaServers } from "./media-servers"
import { YouTubeMoments } from "./youtube-moments"

type Run = { id: number; prompts: Prompt[] }
type Draft = { type: ClipQuestionType; count: number; series: string; due: boolean }

const types: { value: ClipQuestionType; label: string }[] = [
  { value: "all", label: "Mixed" },
  { value: "listening", label: "Which line do you hear?" },
  { value: "cloze", label: "Fill the gap" },
  { value: "meaning", label: "What does it mean?" },
]
const counts = [5, 10, 20]
const control =
  "mt-1 block h-11 w-full min-w-0 truncate rounded-sm border border-border bg-background px-3 font-normal text-foreground"
const label = "block min-w-0 text-sm font-medium text-muted-foreground"

class ClipSetError extends Error {}

function configure(draft: Draft): ClipQuizConfig {
  return {
    level: 0,
    question_type: draft.type,
    use_srs: draft.due,
    question_count: draft.count,
    shuffle_options: true,
    ...(draft.series ? { series: draft.series } : {}),
  }
}

async function begin(api: ReturnType<typeof createApiService>, draft: Draft): Promise<Run> {
  const response = await api.clips.start(configure(draft))
  const prompts: Prompt[] = (response.questions ?? []).map((question) => ({
    id: question.id,
    prompt: [question.question_text],
    options: question.answers,
    correct: question.correct_index,
    explanation: question.explanation,
    clip: question.clip,
  }))
  if (!prompts.length) {
    throw new ClipSetError(
      draft.due ? "No clips are due for review right now." : "No clips matched. Try another show or type.",
    )
  }
  if (
    !response.id ||
    new Set(prompts.map((p) => p.id)).size !== prompts.length ||
    prompts.some(
      (p) =>
        !Number.isSafeInteger(p.id) ||
        !p.clip ||
        (p.clip.kind === "video" ? p.clip.clip_id !== p.id : !p.clip.url) ||
        !p.prompt[0] ||
        p.options.length < 2 ||
        !p.options[p.correct] ||
        p.options.some((choice) => !choice),
    )
  ) {
    throw new ClipSetError("This set has an incomplete question. Try again.")
  }
  return { id: response.id, prompts }
}

async function save(api: ReturnType<typeof createApiService>, run: Run, picks: number[]) {
  if (run.prompts.length !== picks.length) throw new Error("Incomplete clip set")
  const result: GrammarResult = await api.clips.submit({
    session_id: run.id,
    answers: run.prompts.map((p, i) => ({ question_id: p.id, answer: picks[i] })),
  })
  if (
    result.session_id !== run.id ||
    result.total !== picks.length ||
    !Array.isArray(result.results) ||
    result.results.length !== picks.length
  ) {
    throw new Error("Unexpected clip result")
  }
  return result
}

export function ClipPractice() {
  const { isLoaded, userId } = useAuth()
  if (!isLoaded || !userId) return <p role="status">Loading clips…</p>
  return <ClipSession key={userId} userId={userId} />
}

function ClipSession({ userId }: { userId: string }) {
  const play = useStudySound()
  const api = createApiService(useApiClient())
  const cache = useQueryClient()
  const [draft, setDraft] = useState<Draft>({ type: "all", count: 10, series: "", due: false })
  const [run, setRun] = useState<Run | null>(null)
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const inFlight = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)

  const library = useQuery({
    queryKey: ["clips", userId, "library"],
    queryFn: api.clips.library,
    retry: false,
  })

  const start = useMutation({
    mutationFn: (options: Draft) => begin(api, options),
    retry: false,
    onSuccess: (next) => {
      setRun(next)
      setIndex(0)
      setPicks([])
      submit.reset()
    },
    onSettled: () => {
      inFlight.current = false
    },
  })

  const submit = useMutation({
    mutationFn: ({ current, answers }: { current: Run; answers: number[] }) => save(api, current, answers),
    retry: false,
    onSuccess: () => {
      play("complete")
      heading.current?.focus()
      void cache.invalidateQueries({ queryKey: ["dashboard"] })
      void cache.invalidateQueries({ queryKey: ["clips", userId, "library"] })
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

  function finish() {
    if (!run || inFlight.current || picks.length !== run.prompts.length) return
    inFlight.current = true
    submit.mutate({ current: run, answers: picks })
  }

  function reset() {
    start.reset()
    submit.reset()
    setRun(null)
    setPicks([])
    heading.current?.focus()
  }

  const shows = library.data?.series ?? []
  const chosen = shows.find((show) => show.title === draft.series)
  const available = draft.due
    ? (chosen?.due ?? library.data?.due ?? 0)
    : (chosen?.clips ?? library.data?.total ?? 0)

  return (
    <div className="mx-auto max-w-5xl">
      <Link
        href="/study"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        Study activities
      </Link>
      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-1 mb-3 text-3xl font-bold tracking-tight outline-none sm:mb-7 sm:text-4xl"
      >
        Clips from your shows
      </h1>
      {!run ? (
        library.isLoading ? (
          <p role="status">Loading your clips…</p>
        ) : library.isError ? (
          <p role="alert">Couldn’t load your clips. Check your connection and try again.</p>
        ) : !library.data?.total ? (
          <section className="max-w-2xl space-y-2 border-t border-border py-6">
            <h2 className="text-xl font-semibold">No clips synced yet</h2>
            <p className="text-muted-foreground">
              Clips appear here once a linked Jellyfin server sends lines from shows with Japanese subtitles,
              or once you save a YouTube moment below.
            </p>
          </section>
        ) : (
          <form
            className="max-w-2xl space-y-5 border-t border-border py-6"
            onSubmit={(event) => {
              event.preventDefault()
              launch()
            }}
          >
            <p className="text-muted-foreground">
              {library.data.total} clips from {shows.length} {shows.length === 1 ? "show" : "shows"},{" "}
              {library.data.due} due for review.
            </p>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <label className={label}>
                Show
                <select
                  className={control}
                  value={draft.series}
                  onChange={(event) => setDraft({ ...draft, series: event.target.value })}
                >
                  <option value="">All shows</option>
                  {shows.map((show) => (
                    <option key={show.title} value={show.title}>
                      {show.title} ({show.clips})
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Question
                <select
                  className={control}
                  value={draft.type}
                  onChange={(event) => setDraft({ ...draft, type: event.target.value as ClipQuestionType })}
                >
                  {types.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Clips per set
                <select
                  className={control}
                  value={draft.count}
                  onChange={(event) => setDraft({ ...draft, count: Number(event.target.value) })}
                >
                  {counts.map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-3 self-end text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={draft.due}
                  onChange={(event) => setDraft({ ...draft, due: event.target.checked })}
                />
                Only clips due for review
              </label>
            </div>
            {start.error && (
              <p role="alert">
                {start.error instanceof ClipSetError
                  ? start.error.message
                  : "Couldn’t start this set. Check your connection and try again."}
              </p>
            )}
            <button
              type="submit"
              className="action w-full justify-center sm:w-auto"
              disabled={start.isPending || available === 0}
            >
              {start.isPending ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Start clips <ArrowRight className="size-4" />
            </button>
          </form>
        )
      ) : submit.isPending ? (
        <p role="status" className="flex items-center gap-3 border-t border-border py-8">
          <LoaderCircle className="size-5 animate-spin" />
          Saving your answers…
        </p>
      ) : submit.isError ? (
        <section className="space-y-4 border-t border-border py-8">
          <p role="alert">We couldn’t confirm the save. Your answers are still here.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" className="action w-full justify-center sm:w-auto" onClick={finish}>
              Retry save
            </button>
            <button type="button" onClick={reset} className="min-h-11 underline">
              Discard this set
            </button>
          </div>
        </section>
      ) : submit.data ? (
        <Results
          session={run}
          result={submit.data}
          review={false}
          reset={reset}
          start={() => {
            reset()
            launch()
          }}
        />
      ) : (
        <Question
          key={run.id + "-" + index}
          prompt={run.prompts[index]}
          cards={false}
          index={index}
          total={run.prompts.length}
          target={0}
          answer={picks[index]}
          onPick={(i) => setPicks((previous) => (previous.length === index ? [...previous, i] : previous))}
          onNext={() => {
            if (index + 1 === run.prompts.length) finish()
            else setIndex(index + 1)
          }}
          onSettings={reset}
        />
      )}
      {!run ? <MediaServers userId={userId} /> : null}
      {!run ? <YouTubeMoments userId={userId} /> : null}
    </div>
  )
}
