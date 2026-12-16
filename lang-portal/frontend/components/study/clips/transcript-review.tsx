"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { ApiError } from "@/lib/api-client"
import { clipLibraryKey } from "@/lib/learner-start"
import { createApiService } from "@/services/api"
import type { ClipTranscript } from "@/types/api"
import { ClipPlayer } from "./clip-player"

type ReviewProps = { userId: string; pending: number }

export function TranscriptReview({ userId, pending }: ReviewProps) {
  const [open, setOpen] = useState(false)
  const [after, setAfter] = useState(0)
  const [saved, setSaved] = useState(false)
  const api = createApiService(useApiClient())
  const cache = useQueryClient()
  const next = useQuery({
    queryKey: ["clips", userId, "transcripts", after],
    queryFn: () => api.clips.transcript(after),
    enabled: open && pending > 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })

  if (!pending)
    return saved ? (
      <p role="status" className="mb-4">
        All transcripts checked.
      </p>
    ) : null

  const line = next.data?.line
  return (
    <section className="max-w-2xl border-t border-border py-4">
      <h2 className="text-lg font-semibold">
        {pending} {pending === 1 ? "transcript needs" : "transcripts need"} checking
      </h2>
      <p className="text-sm text-muted-foreground">
        Automatic transcripts can miss words. These clips stay out of quizzes and reviews until you check
        them.
      </p>
      <button
        type="button"
        className="min-h-11 font-medium text-primary underline"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          setSaved(false)
        }}
      >
        {open ? "Close transcript check" : "Check transcripts"}
      </button>
      {open && saved && (
        <p role="status" className="text-sm">
          Transcript confirmed for quizzes.
        </p>
      )}
      {open &&
        (next.isError ? (
          <p role="alert">
            Couldn’t load this transcript.{" "}
            <button className="min-h-11 underline" type="button" onClick={() => void next.refetch()}>
              Try again
            </button>
          </p>
        ) : next.isPending ? (
          <p role="status">Loading transcript…</p>
        ) : line ? (
          <TranscriptEditor
            key={line.id + line.updated_at}
            line={line}
            userId={userId}
            pending={pending}
            advance={(approved) => {
              setSaved(approved)
              setAfter(line.id)
            }}
            reload={() => {
              void next.refetch()
              void cache.invalidateQueries({ queryKey: clipLibraryKey(userId) })
            }}
          />
        ) : (
          <p role="status">No more transcripts to check.</p>
        ))}
    </section>
  )
}

function TranscriptEditor({
  userId,
  pending,
  line,
  advance,
  reload,
}: ReviewProps & { line: ClipTranscript; advance: (approved: boolean) => void; reload: () => void }) {
  const [heard, setHeard] = useState(false)
  const [japanese, setJapanese] = useState(line.japanese)
  const [english, setEnglish] = useState(line.english ?? "")
  const api = createApiService(useApiClient())
  const cache = useQueryClient()
  const save = useMutation({
    mutationFn: () =>
      api.clips.review(line.id, {
        updated_at: line.updated_at,
        japanese: japanese.trim(),
        english: english.trim() || null,
      }),
    retry: false,
    onSuccess: async () => {
      advance(true)
      await Promise.all([
        cache.invalidateQueries({ queryKey: clipLibraryKey(userId) }),
        cache.invalidateQueries({ queryKey: ["dashboard", userId] }),
      ])
    },
  })
  const input =
    "mt-1 block min-h-16 w-full rounded-sm border border-border bg-background p-2 text-base text-foreground"
  const episode = [line.season != null && "S" + line.season, line.episode != null && "E" + line.episode]
    .filter(Boolean)
    .join("")
  return (
    <form
      className="space-y-3 py-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (heard && !save.isPending && japanese.trim()) save.mutate()
      }}
    >
      <ClipPlayer
        clip={{ ...line, kind: "video", clip_id: line.id, episode, transcribed: true }}
        onEnded={() => setHeard(true)}
      />
      <p className="text-sm text-muted-foreground">
        Play the full clip. Correct the Japanese and clear the English if it doesn’t match. If you’re unsure,
        leave this clip unchecked.
      </p>
      <label className="block text-sm font-medium">
        Japanese transcript
        <textarea
          lang="ja"
          className={input}
          required
          maxLength={300}
          value={japanese}
          disabled={save.isPending}
          onChange={(event) => setJapanese(event.target.value)}
        />
      </label>
      <label className="block text-sm font-medium">
        English meaning (optional)
        <textarea
          className={input}
          maxLength={500}
          value={english}
          disabled={save.isPending}
          onChange={(event) => setEnglish(event.target.value)}
        />
      </label>
      {save.error && (
        <p role="alert">
          {save.error instanceof ApiError && save.error.status === 409 ? (
            <>
              This clip changed.{" "}
              <button className="min-h-11 underline" type="button" onClick={reload}>
                Load latest transcript
              </button>
            </>
          ) : (
            "Couldn’t save this transcript. Check your text and connection, then try again."
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button className="action" type="submit" disabled={!heard || !japanese.trim() || save.isPending}>
          {save.isPending ? "Saving…" : "Confirm for quizzes"}
        </button>
        {pending > 1 && (
          <button
            type="button"
            className="min-h-11 underline"
            disabled={save.isPending}
            onClick={() => advance(false)}
          >
            Skip for now
          </button>
        )}
      </div>
    </form>
  )
}
