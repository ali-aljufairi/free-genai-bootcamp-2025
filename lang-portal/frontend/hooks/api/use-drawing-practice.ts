"use client"

import { useId } from "react"
import { useQuery } from "@tanstack/react-query"
import { z } from "zod"
import type { useTutorPost } from "@/hooks/api/use-tutor-post"
import { useApiClient } from "@/hooks/useApiClient"
import { ApiError, type ApiClient } from "@/lib/api-client"

export const writingModes = ["kanji", "word", "sentence"] as const
export type WritingMode = (typeof writingModes)[number]

const text = z.string().trim().min(1)
const kanji = z.object({
  id: z.number().int().positive(),
  character: text,
  meanings: z.array(z.string()).nullish(),
  onyomi: z.string().nullish(),
  kunyomi: z.string().nullish(),
  jlpt: z.number().nullish(),
  stroke_count: z.number().nullish(),
  strokes_svg: z.string().nullish(),
})
const translation = { romaji: z.string().nullish(), english: z.string().nullish() }
const word = z.object({ japanese: text, ...translation })
const sentence = z.object({ sentence: text, word: z.string().nullish(), ...translation })

function strokePaths(svg?: string | null) {
  if (!svg) return []
  const source = svg.includes("xmlns:kvg")
    ? svg
    : svg.replace("<svg", '<svg xmlns:kvg="http://kanjivg.tagaini.net"')
  const doc = new DOMParser().parseFromString(source, "image/svg+xml")
  if (doc.querySelector("parsererror")) return []
  return Array.from(doc.querySelectorAll("path[d]"), (path) => path.getAttribute("d") ?? "").filter(Boolean)
}

async function loadPrompt(client: ApiClient, mode: WritingMode, signal: AbortSignal) {
  if (mode === "kanji") {
    const data = kanji.parse(await client.get("/api/writing/kanji/random", { signal }))
    return { mode, text: data.character, paths: strokePaths(data.strokes_svg), ...data } as const
  }
  if (mode === "word") {
    const data = word.parse(await client.get("/api/langportal/words/random", { signal }))
    return { mode, text: data.japanese, ...data } as const
  }
  const data = sentence.parse(await client.get("/api/writing/random-sentence", { signal }))
  return { mode, text: data.sentence, ...data } as const
}

export type WritingPrompt = Awaited<ReturnType<typeof loadPrompt>>

export function useDrawingPractice(mode: WritingMode, userId: string, active: boolean) {
  const client = useApiClient()
  const instance = useId()
  return useQuery({
    queryKey: ["drawing", userId, instance, mode],
    queryFn: ({ signal }) => loadPrompt(client, mode, signal),
    enabled: active,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    retryOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    networkMode: "always",
  })
}

const recognition = z.object({
  feedback: z.string().nullish(),
  target: z.string().nullish(),
  transcription: z.string().nullish(),
  kanji_id: z.number().nullish(),
  character: z.string().nullish(),
  recognized_text: z.string().nullish(),
  detection_mode: z.string().nullish(),
})

const feedback = recognition.extend({
  feedback: text,
  grade: z.string().nullish(),
  accuracy: z.number().min(0).max(100).nullish(),
})

export async function checkDrawing(
  post: ReturnType<typeof useTutorPost>,
  prompt: WritingPrompt,
  image: string,
) {
  const submission =
    prompt.mode === "kanji"
      ? { kanji_id: prompt.id, character: prompt.text }
      : prompt.mode === "word"
        ? { target_word: prompt.text }
        : { target_sentence: prompt.text }
  const path = prompt.mode === "kanji" ? "kanji/feedback" : `feedback-${prompt.mode}`
  const response = await post(`/api/writing/${path}`, { image, ...submission })
  const result = recognition.parse(response)
  if (
    result.detection_mode === "error" ||
    /^error processing/i.test(result.feedback?.trim() ?? "") ||
    (result.target && result.target !== prompt.text) ||
    (result.character && result.character !== prompt.text) ||
    (result.kanji_id && prompt.mode === "kanji" && result.kanji_id !== prompt.id)
  ) {
    throw new Error("Invalid feedback")
  }
  if (prompt.mode !== "kanji") return { mode: prompt.mode, ...feedback.parse(response) }

  const reading = result.recognized_text?.trim() || result.transcription?.trim() || ""
  const empty = result.detection_mode === "empty_canvas"
  const readable = !empty && result.detection_mode !== "no_cjk_detected" && /^\p{Script=Han}+$/u.test(reading)
  return { mode: prompt.mode, reading: readable ? reading : "", empty }
}

export function writingError(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Your session expired. Sign in again to keep practicing."
    if (error.status === 403) return "Your account doesn’t have access to handwriting practice."
    if ([400, 413, 422].includes(error.status ?? 0))
      return "We couldn’t read this drawing. Try adjusting your strokes and check again."
  }
  return fallback
}
