"use client"

import { useState } from "react"
import { LoaderCircle } from "lucide-react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import type { ClipMedia, NewYouTubeMoment } from "@/types/api"
import { ClipPlayer } from "./clip-player"
import { MAX_MOMENT_MS, MIN_MOMENT_MS, YOUTUBE_EMBED, clock, linkStart, parseTime, videoId } from "./youtube"

type Draft = { link: string; start: string; end: string; japanese: string; english: string; series: string }

const empty: Draft = { link: "", start: "", end: "", japanese: "", english: "", series: "" }
const control = "mt-1 block h-11 w-full min-w-0 rounded-sm border border-border bg-background px-3"
const label = "block min-w-0 text-sm font-medium text-muted-foreground"

/** Checks a draft and turns it into what the server takes, or explains what to fix. */
function read(draft: Draft): { moment: NewYouTubeMoment } | { problem: string } {
  const video = videoId(draft.link)
  if (!video) return { problem: "Paste a link to a YouTube video." }
  const start = parseTime(draft.start)
  const end = parseTime(draft.end)
  if (start === null || end === null) return { problem: "Enter the start and end like 1:23 or 1:23.5." }
  if (end - start < MIN_MOMENT_MS) {
    return { problem: "End the moment at least half a second after it starts." }
  }
  if (end - start > MAX_MOMENT_MS) return { problem: "Keep a moment to 30 seconds or less." }
  const japanese = draft.japanese.trim()
  if (!japanese) return { problem: "Type the Japanese line you hear." }
  return {
    moment: {
      video,
      start_ms: start,
      end_ms: end,
      japanese,
      english: draft.english.trim() || null,
      series: draft.series.trim() || "YouTube",
    },
  }
}

function preview(moment: NewYouTubeMoment): ClipMedia {
  return {
    kind: "youtube",
    url: YOUTUBE_EMBED + moment.video,
    series: moment.series ?? "YouTube",
    title: "From " + clock(moment.start_ms),
    duration_ms: moment.end_ms - moment.start_ms,
    start_ms: moment.start_ms,
    end_ms: moment.end_ms,
  }
}

export function YouTubeMoments({ userId }: { userId: string }) {
  const api = createApiService(useApiClient())
  const cache = useQueryClient()
  const [draft, setDraft] = useState<Draft>(empty)
  const [problem, setProblem] = useState<string | null>(null)
  const [showing, setShowing] = useState<NewYouTubeMoment | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)
  const key = ["clips", userId, "moments"]

  const moments = useQuery({ queryKey: key, queryFn: api.clips.moments, retry: false })
  const save = useMutation({
    mutationFn: (moment: NewYouTubeMoment) => api.clips.saveMoment(moment),
    retry: false,
    onSuccess: () => {
      setDraft((current) => ({ ...empty, link: current.link, series: current.series }))
      setShowing(null)
      void cache.invalidateQueries({ queryKey: ["clips", userId] })
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.clips.removeMoment(id),
    retry: false,
    onSuccess: () => {
      setRemoving(null)
      void cache.invalidateQueries({ queryKey: ["clips", userId] })
    },
  })

  const list = moments.data?.moments ?? []
  const full = list.length >= (moments.data?.max ?? 500)

  function change(field: keyof Draft, value: string) {
    setProblem(null)
    setDraft((current) => {
      const next = { ...current, [field]: value }
      if (field === "link" && !current.start.trim()) {
        const start = linkStart(value)
        if (start !== null) next.start = clock(start)
      }
      return next
    })
  }

  function check(): NewYouTubeMoment | null {
    const result = read(draft)
    if ("problem" in result) {
      setProblem(result.problem)
      return null
    }
    return result.moment
  }

  return (
    <section className="max-w-2xl space-y-4 border-t border-border py-6" aria-labelledby="youtube-moments">
      <div className="space-y-1">
        <h2 id="youtube-moments" className="text-xl font-semibold">
          YouTube moments
        </h2>
        <p className="text-muted-foreground">
          Save a line from a YouTube video with its start and end times. The quiz plays that moment in
          YouTube’s own player, so nothing is downloaded or copied.
        </p>
      </div>
      {full ? (
        <p className="text-sm text-muted-foreground">You’ve saved as many moments as Sorami allows.</p>
      ) : (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            const moment = check()
            if (moment && !save.isPending) save.mutate(moment)
          }}
        >
          <label className={`${label} sm:col-span-2`}>
            YouTube link
            <input
              className={control}
              inputMode="url"
              placeholder="https://youtu.be/…"
              value={draft.link}
              onChange={(event) => change("link", event.target.value)}
            />
          </label>
          <label className={label}>
            Starts at
            <input
              className={control}
              placeholder="1:23"
              value={draft.start}
              onChange={(event) => change("start", event.target.value)}
            />
          </label>
          <label className={label}>
            Ends at
            <input
              className={control}
              placeholder="1:26.5"
              value={draft.end}
              onChange={(event) => change("end", event.target.value)}
            />
          </label>
          <label className={`${label} sm:col-span-2`}>
            Japanese line
            <input
              className={control}
              lang="ja"
              maxLength={300}
              value={draft.japanese}
              onChange={(event) => change("japanese", event.target.value)}
            />
          </label>
          <label className={label}>
            English meaning (optional)
            <input
              className={control}
              maxLength={500}
              value={draft.english}
              onChange={(event) => change("english", event.target.value)}
            />
          </label>
          <label className={label}>
            Collection (optional)
            <input
              className={control}
              placeholder="YouTube"
              maxLength={80}
              value={draft.series}
              onChange={(event) => change("series", event.target.value)}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button type="submit" className="action" disabled={save.isPending}>
              {save.isPending ? <LoaderCircle className="size-4 animate-spin" /> : null}
              <span>Save moment</span>
            </button>
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => {
                const moment = check()
                if (moment) setShowing(moment)
              }}
            >
              Preview
            </button>
          </div>
          {problem ? (
            <p role="alert" className="sm:col-span-2">
              {problem}
            </p>
          ) : null}
          {save.isError ? (
            <p role="alert" className="sm:col-span-2">
              {save.error.message || "Couldn’t save the moment. Try again."}
            </p>
          ) : null}
        </form>
      )}
      {showing ? <ClipPlayer clip={preview(showing)} /> : null}
      {moments.isLoading ? (
        <p role="status">Loading your moments…</p>
      ) : moments.isError ? (
        <p role="alert">Couldn’t load your moments. Check your connection and try again.</p>
      ) : list.length ? (
        <ul className="divide-y divide-border">
          {list.map((moment) => (
            <li key={moment.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p lang="ja" className="truncate font-medium">
                  {moment.japanese}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {moment.series} · {clock(moment.start_ms)} to {clock(moment.end_ms)}
                </p>
              </div>
              {removing === moment.id ? (
                <span className="flex items-center gap-3">
                  <button
                    type="button"
                    className="min-h-11 font-medium text-destructive underline"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(moment.id)}
                  >
                    Remove moment
                  </button>
                  <button type="button" className="min-h-11 underline" onClick={() => setRemoving(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="min-h-11 underline" onClick={() => setRemoving(moment.id)}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {remove.isError && <p role="alert">Couldn’t remove that moment. Try again.</p>}
    </section>
  )
}
