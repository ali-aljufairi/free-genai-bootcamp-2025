"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useRef, useState } from "react"
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react"
import { useAuth } from "@clerk/nextjs"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useStudySound } from "@/components/study/sound-toggle"
import { clipLibraryQuery } from "@/hooks/api/study-queries"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import type { ClipQuestionType, ClipQuizConfig, GrammarResult } from "@/types/api"
import { Question } from "../practice/question"
import { Results } from "../practice/results"
import type { Prompt } from "../practice/session"
import { TranscriptReview } from "./transcript-review"
import { MediaServers } from "./media-servers"
import { YouTubeMoments } from "./youtube-moments"

type Run = { id: number; prompts: Prompt[] }
type Draft = { type: ClipQuestionType; count: number; series: string; due: boolean }

const types: { value: ClipQuestionType; label: string }[] = [
  { value: "all", label: "Mixed" },
  { value: "listening", label: "Which line do you hear?" },
  { value: "cloze", label: "Fill the gap" },
  { value: "meaning", label: "Line meaning in English" },
  { value: "familiar", label: "Words I’ve practiced" },
  { value: "word_meaning", label: "Word meaning in English" },
  { value: "word_reading", label: "How is this word read?" },
]
const hints: Record<ClipQuestionType, string> = {
  all: "Mix listening, missing words, English meanings and readings. Look out for words you’ve practiced.",
  listening: "Listen for the Japanese line and choose what you heard.",
  cloze: "Use the audio to complete a Japanese line.",
  meaning:
    "Choose the English subtitle that matches the Japanese line. This needs matching English subtitles.",
  familiar: "Listen for a word you’ve answered correctly in vocabulary practice.",
  word_meaning: "Choose the English meaning of a word from the clip. No English subtitles needed.",
  word_reading: "Listen for how a word written in kanji is pronounced.",
}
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
    passage: question.question_type === "meaning" ? "What does this line mean in English?" : undefined,
    options: question.answers,
    correct: question.correct_index,
    explanation: question.explanation,
    clip: question.clip,
    clipType: question.question_type,
  }))
  if (!prompts.length) {
    if (!draft.due && draft.type === "familiar")
      throw new ClipSetError(
        "No practiced words matched these clips. Try another show or Word meaning in English.",
      )
    if (!draft.due && draft.type === "meaning")
      throw new ClipSetError("There aren’t enough matching English subtitles. Try Word meaning in English.")
    throw new ClipSetError(
      draft.due ? "No due clips match this question type." : "No clips matched. Try another show or type.",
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
  const client = useApiClient()
  const api = createApiService(client)
  const cache = useQueryClient()
  const params = useSearchParams()
  const [draft, setDraft] = useState<Draft>({
    type: "all",
    count: 10,
    series: "",
    due: params.get("review") === "due",
  })
  const [run, setRun] = useState<Run | null>(null)
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const inFlight = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)

  const library = useQuery(clipLibraryQuery(client, userId))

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

  function pick(choice: number) {
    if (!run || picks.length !== index) return
    setPicks([...picks, choice])
    const next = run.prompts[index + 1]?.clip
    if (next?.kind === "video") {
      // Warm just the short-lived playback link while the learner reads feedback.
      // The browser loads private media only when that question is open.
      void cache.prefetchQuery({
        queryKey: ["clips", userId, "playback", next.clip_id],
        queryFn: () => api.clips.playback(next.clip_id),
        staleTime: 60_000,
        gcTime: 60_000,
        retry: false,
      })
    }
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

  const active = !!run && !submit.isPending && !submit.isError && !submit.data
  return (
    <div data-clip-session={active || undefined} className={active ? "min-w-0" : "mx-auto max-w-5xl"}>
      <div hidden={active}>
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
      </div>
      {!run && library.data && <TranscriptReview userId={userId} pending={library.data.pending ?? 0} />}
      {!run ? (
        library.isLoading ? (
          <p role="status">Loading your clips…</p>
        ) : library.isError ? (
          <p role="alert">Couldn’t load your clips. Check your connection and try again.</p>
        ) : !library.data?.total && library.data?.pending ? null : !library.data?.total ? (
          <section className="max-w-2xl space-y-2 border-t border-border py-6">
            <h2 className="text-xl font-semibold">No clips synced yet</h2>
            <p className="text-muted-foreground">
              Link Jellyfin below to generate clips automatically from your episodes. The plugin uses Japanese
              subtitles or optional speech transcription. You can also search for YouTube playlists below.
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
              {library.data.total} {library.data.total === 1 ? "clip" : "clips"} from {shows.length}{" "}
              {shows.length === 1 ? "show" : "shows"}, {library.data.due} due for review.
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
                  aria-describedby="clip-question-hint"
                  onChange={(event) => {
                    start.reset()
                    setDraft({ ...draft, type: event.target.value as ClipQuestionType })
                  }}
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
            <p id="clip-question-hint" className="text-sm text-muted-foreground" aria-live="polite">
              {hints[draft.type]}
            </p>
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
          onPick={pick}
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
