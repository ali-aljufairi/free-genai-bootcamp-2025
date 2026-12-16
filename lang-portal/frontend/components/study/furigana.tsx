"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { useAuth } from "@clerk/nextjs"
import { useQuery } from "@tanstack/react-query"
import * as z from "zod"
import { useStudyPreference } from "@/stores/study-preferences"
import { useApiClient } from "@/hooks/useApiClient"
import type { ApiClient } from "@/lib/api-client"

const modes = z.enum(["advanced", "all", "off"])
type Mode = z.infer<typeof modes>
const span = z.object({
  start: z.int().nonnegative(),
  end: z.int().positive(),
  kana: z.string(),
  level: z.int().min(0).max(5),
})
const annotationBatch = z.array(z.array(span)).max(40)
export type ReadingSpan = z.infer<typeof span>

export function inlineReadings(value: unknown, count: number) {
  if (!Array.isArray(value) || value.length !== count) return
  const result = annotationBatch.safeParse(value)
  return result.success ? result.data : undefined
}
type Request = { text: string; resolve: (value: ReadingSpan[]) => void; reject: (reason: unknown) => void }

// One short request per group of visible lines. The queue belongs to the
// signed-in shell, so two accounts can never contribute to the same batch.
function readings(client: ApiClient) {
  let queue: Request[] = []
  let size = 0
  async function flush() {
    const batch = queue
    queue = []
    size = 0
    if (!batch.length) return
    try {
      const result = await client.post<{ lines: ReadingSpan[][] }>("/api/langportal/furigana", {
        lines: batch.map((row) => row.text),
      })
      if (result.lines.length !== batch.length) throw new Error("Incomplete readings")
      batch.forEach((row, i) => row.resolve(result.lines[i]))
    } catch (error) {
      batch.forEach((row) => row.reject(error))
    }
  }
  return (text: string) =>
    new Promise<ReadingSpan[]>((resolve, reject) => {
      if (queue.length >= 40 || size + text.length > 8000) void flush()
      if (!queue.length) queueMicrotask(() => void flush())
      size += text.length
      queue.push({ text, resolve, reject })
    })
}

type Preferences = {
  mode: Mode
  level: number
  userId: string
  get: (text: string) => Promise<ReadingSpan[]>
}
const Context = createContext<Preferences | null>(null)
export function FuriganaProvider({ level, children }: { level?: number; children: ReactNode }) {
  const { userId } = useAuth()
  const client = useApiClient()
  const [mode] = useStudyPreference("furigana", modes, "advanced")
  const get = useMemo(() => readings(client), [client, userId])
  const value = useMemo(
    () => (userId ? { userId, level: level || 5, mode, get } : null),
    [userId, level, mode, get],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function FuriganaSelect({ className, id }: { className: string; id?: string }) {
  const [mode, setMode] = useStudyPreference("furigana", modes, "advanced")
  return (
    <select
      className={className}
      id={id}
      aria-label="Furigana"
      value={mode}
      onChange={(e) => setMode(modes.parse(e.target.value))}
    >
      <option value="advanced">Above my level</option>
      <option value="all">All words</option>
      <option value="off">Off</option>
    </select>
  )
}

export function useFuriganaMode() {
  return useContext(Context)?.mode ?? "off"
}

type RenderText = (text: string, offset: number) => ReactNode

function ruby(text: string, spans: ReadingSpan[], prefs: Preferences, renderText?: RenderText) {
  let offset = 0
  function part(value: string) {
    const result = renderText ? renderText(value, offset) : value
    offset += value.length
    return result
  }
  const chars = Array.from(text)
  const parts: ReactNode[] = []
  let index = 0
  for (const span of spans) {
    if (prefs.mode === "advanced" && span.level > 0 && span.level >= prefs.level) continue
    if (!span.kana || span.start < index || span.end <= span.start || span.end > chars.length) continue
    const rest = chars.slice(span.end, span.end + span.kana.length + 2).join("")
    if (rest.startsWith("（" + span.kana + "）") || rest.startsWith("(" + span.kana + ")")) continue
    parts.push(part(chars.slice(index, span.start).join("")))
    parts.push(
      <ruby className="study-ruby" key={span.start} lang="ja">
        {part(chars.slice(span.start, span.end).join(""))}
        <rt>{span.kana}</rt>
      </ruby>,
    )
    index = span.end
  }
  if (!index) return part(text)
  parts.push(part(chars.slice(index).join("")))
  return parts
}

function Annotated({
  text,
  prefs,
  renderText,
}: {
  text: string
  prefs: Preferences
  renderText?: RenderText
}) {
  const { data } = useQuery({
    queryKey: ["furigana", prefs.userId, text],
    queryFn: () => prefs.get(text),
    retry: false,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  })
  return data ? ruby(text, data, prefs, renderText) : renderText ? renderText(text, 0) : text
}

export function ReadingText({
  text,
  spans,
  hidden = false,
  kana,
  level,
  renderText,
}: {
  renderText?: RenderText
  text: string
  spans?: ReadingSpan[]
  hidden?: boolean
  kana?: string
  level?: number
}) {
  const prefs = useContext(Context)
  if (hidden || !prefs || prefs.mode === "off" || !/[\p{Script=Han}]/u.test(text))
    return renderText ? renderText(text, 0) : text
  if (kana && kana !== text)
    return ruby(
      text,
      [{ start: 0, end: Array.from(text).length, kana, level: level ?? 0 }],
      prefs,
      renderText,
    )
  if (text.length > 8000) return renderText ? renderText(text, 0) : text
  return spans ? (
    ruby(text, spans, prefs, renderText)
  ) : (
    <Annotated text={text} prefs={prefs} renderText={renderText} />
  )
}
