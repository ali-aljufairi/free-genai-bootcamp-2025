"use client"

import { Translation } from "@/components/study/translation"
import { useLessonTopic } from "@/components/coach/lesson-context"
import { useAuth } from "@clerk/nextjs"
import { useMutation } from "@tanstack/react-query"
import {
  ArrowRight,
  Check,
  Eraser,
  Eye,
  EyeOff,
  LoaderCircle,
  Pause,
  PencilLine,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Trash2,
  Undo2,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  checkDrawing,
  useDrawingPractice,
  writingError,
  writingModes,
  type WritingMode,
  type WritingPrompt,
} from "@/hooks/api/use-drawing-practice"
import { useDrawingCanvas } from "@/hooks/use-drawing-canvas"
import { useTutorPost } from "@/hooks/api/use-tutor-post"

const tool =
  "inline-flex min-h-11 items-center justify-center gap-1.5 px-2 text-sm font-medium text-primary hover:bg-secondary disabled:opacity-40 sm:px-3"
const editTool = `${tool} max-sm:min-w-11 max-sm:flex-col max-sm:gap-0.5 max-sm:px-1 max-sm:text-xs`
const writingAction =
  "action max-sm:flex-1 max-sm:gap-2 max-sm:px-3 max-sm:text-sm max-[23rem]:justify-center max-[23rem]:px-2 max-[23rem]:[&_svg]:hidden"
const player = "grid size-11 place-items-center text-primary hover:bg-secondary disabled:opacity-40"

function StrokeGuide({ paths, paused }: { paths: string[]; paused: boolean }) {
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(true)
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches)

  useEffect(() => {
    if (!playing || paused || !visible || paths.length < 2) return
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % paths.length), 1100)
    return () => window.clearInterval(timer)
  }, [playing, paused, visible, paths.length])

  if (!paths.length) return <p className="mt-4 text-sm">No stroke guide available for this kanji.</p>
  return (
    <div className="mt-2 grid w-full max-w-[20rem] grid-cols-[auto_1fr] bg-card text-foreground sm:mt-4 sm:block sm:border-t sm:border-[var(--paper)]/35 sm:bg-transparent sm:text-inherit">
      <div className="col-start-2 flex flex-wrap items-center justify-between gap-x-2 px-3 text-sm font-medium sm:px-0">
        <span>{visible ? `Stroke ${index + 1} of ${paths.length}` : "Stroke order"}</span>
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 hover:underline max-sm:text-primary"
          aria-expanded={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          <span className={visible ? "max-[23rem]:sr-only" : undefined}>
            {visible ? "Hide guide" : "Show guide"}
          </span>
        </button>
      </div>
      {visible && (
        <div className="contents sm:flex sm:items-center sm:justify-evenly sm:bg-card sm:p-2 sm:text-foreground">
          <svg
            role="img"
            aria-label={`Stroke ${index + 1} of ${paths.length}`}
            viewBox="0 0 109 109"
            className="col-start-1 row-span-2 row-start-1 size-22 self-center border-r sm:size-36 sm:border-0"
            fill="none"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {paths.map((path, i) => (
              <path
                key={i}
                d={path}
                stroke={i === index ? "var(--primary)" : "currentColor"}
                opacity={i < index ? 0.7 : i === index ? 1 : 0.09}
              />
            ))}
          </svg>
          <div className="flex justify-around border-t sm:flex-col sm:border-0">
            <button
              type="button"
              className={player}
              aria-label="Reset guide"
              onClick={() => {
                setPlaying(false)
                setIndex(0)
              }}
            >
              <RotateCcw className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              className={player}
              aria-label={playing ? "Pause guide" : "Play guide"}
              onClick={() => setPlaying(!playing)}
              disabled={paths.length < 2}
            >
              {playing ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}
            </button>
            <button
              type="button"
              className={player}
              aria-label="Next stroke"
              disabled={index === paths.length - 1}
              onClick={() => {
                setPlaying(false)
                setIndex(index + 1)
              }}
            >
              <SkipForward className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Prompt({ prompt, paused }: { prompt: WritingPrompt; paused: boolean }) {
  return (
    <div className="flex min-w-0 flex-col items-center justify-center bg-[var(--blue)] px-3 py-2 text-center text-[var(--paper)] [overflow-wrap:anywhere] sm:p-7">
      {prompt.mode === "kanji" ? (
        <>
          <div className="flex w-full items-center justify-center gap-4 md:flex-col md:gap-2">
            <h2 lang="ja" className="shrink-0 text-7xl leading-tight font-medium md:text-8xl">
              {prompt.text}
            </h2>
            <div className="text-left text-sm sm:space-y-1 md:text-center">
              <p className="text-lg font-semibold">
                <Translation>{prompt.meanings?.join(", ")}</Translation>
              </p>
              {prompt.onyomi && <p lang="ja">音読み　{prompt.onyomi}</p>}
              {prompt.kunyomi && <p lang="ja">訓読み　{prompt.kunyomi}</p>}
              <div className="flex flex-wrap gap-x-3 font-medium text-[var(--sun)] md:justify-center">
                {prompt.jlpt ? <span>JLPT N{prompt.jlpt}</span> : null}
                {prompt.stroke_count ? (
                  <span>
                    {prompt.stroke_count} {prompt.stroke_count === 1 ? "stroke" : "strokes"}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <StrokeGuide paths={prompt.paths} paused={paused} />
        </>
      ) : (
        <>
          <h2
            lang="ja"
            className={
              prompt.mode === "word"
                ? "text-4xl leading-snug font-medium sm:text-5xl"
                : "text-2xl leading-relaxed font-medium sm:text-3xl"
            }
          >
            {prompt.text}
          </h2>
          {prompt.romaji && <p className="mt-3 text-[var(--ice)]">{prompt.romaji}</p>}
          {prompt.english && (
            <p className="mt-1 text-lg">
              <Translation>{prompt.english}</Translation>
            </p>
          )}
          {prompt.mode === "sentence" && prompt.word && (
            <p className="mt-4 font-semibold text-[var(--sun)]">
              Focus word　<span lang="ja">{prompt.word}</span>
            </p>
          )}
        </>
      )}
    </div>
  )
}

interface WorksheetProps {
  prompt: WritingPrompt
  active: boolean
  loading: boolean
  refresh: () => void
}

function KanjiReading({ reading, target, empty }: { reading: string; target: string; empty: boolean }) {
  if (!reading)
    return (
      <>
        <h3 className="font-semibold">No clear reading</h3>
        <p>
          {empty
            ? "There’s too little ink to read. Try writing a larger character."
            : "We couldn’t identify a kanji. Retry the check or adjust your drawing."}
        </p>
      </>
    )

  const match = reading === target
  return (
    <>
      <h3 className="font-semibold">{match ? "Reading matches" : "Compare with the example"}</h3>
      <p className="flex flex-wrap items-baseline gap-x-3">
        Read as{" "}
        <strong lang="ja" className="text-2xl">
          {reading}
        </strong>
        {!match && (
          <>
            Target{" "}
            <strong lang="ja" className="text-2xl">
              {target}
            </strong>
          </>
        )}
      </p>
      {Array.from(reading).length > 1 && <p>More than one character was detected. Try writing just one.</p>}
    </>
  )
}

function Worksheet({ prompt, active, loading, refresh }: WorksheetProps) {
  const post = useTutorPost()
  const checking = useRef(false)
  const [canvasError, setCanvasError] = useState("")
  const feedback = useRef<HTMLDivElement>(null)
  const check = useMutation({
    mutationFn: (image: string) => checkDrawing(post, prompt, image),
    retry: false,
    gcTime: 0,
    networkMode: "always",
    onSettled: () => {
      checking.current = false
    },
  })
  const locked = check.isPending || loading
  const canvas = useDrawingCanvas(locked, () => {
    setCanvasError("")
    if (check.data || check.error) check.reset()
  })
  const disabled = locked || canvas.drawing
  const result = check.data
  const retryReading = result?.mode === "kanji" && !result.reading
  const recognized = result?.mode !== "kanji" && (result?.recognized_text ?? result?.transcription)
  const single = prompt.mode === "kanji"

  useEffect(() => {
    if (active && (result || check.error || canvasError)) {
      feedback.current?.scrollIntoView({ block: "nearest" })
    }
  }, [active, result, check.error, canvasError])

  function submit() {
    if (disabled || checking.current || (result && !retryReading)) return
    let image
    try {
      image = canvas.exportInk()
    } catch {
      setCanvasError("Couldn’t prepare your drawing. Try checking it again.")
      return
    }
    if (!image) {
      setCanvasError(`The page is blank. Write the ${prompt.mode} first.`)
      canvas.setErase(false)
      return
    }
    setCanvasError("")
    checking.current = true
    check.mutate(image)
  }

  return (
    <div className="grid min-w-0 md:grid-cols-[38%_1fr]">
      <Prompt prompt={prompt} paused={canvas.drawing || !active} />
      <div className="min-w-0 space-y-1 px-3 pb-3 sm:space-y-3 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h3 className="text-lg font-semibold">Write the {prompt.mode}</h3>
          <button type="button" className={tool} onClick={refresh} disabled={disabled}>
            <RefreshCw aria-hidden className={`size-4 ${loading ? "animate-spin" : ""}`} />
            New {prompt.mode}
          </button>
        </div>
        <div
          className={`relative mx-auto border border-input bg-[var(--paper)] ${single ? "max-w-[23rem]" : ""}`}
        >
          <canvas
            {...canvas.props}
            width={single ? 720 : 960}
            height={single ? 720 : 640}
            className={`block h-auto w-full touch-none select-none ${locked ? "cursor-wait" : "cursor-crosshair"}`}
            aria-label={`Writing area for ${prompt.text}. Use your finger, pen or mouse.`}
          />
          <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="absolute inset-x-0 border-t border-dashed border-[var(--blue)]/25" />
            {single && <span className="absolute inset-y-0 border-l border-dashed border-[var(--blue)]/25" />}
            {!canvas.hasStrokes && (
              <span className="relative bg-[var(--paper)] px-3 py-2 text-sm text-[var(--deep-blue)]">
                Draw here
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-2 pt-1 sm:pt-0">
          <div className="flex flex-wrap items-center">
            <button
              type="button"
              className={editTool}
              disabled={disabled || !canvas.hasStrokes}
              onClick={() => canvas.undo()}
            >
              <Undo2 className="size-4" aria-hidden />
              Undo
            </button>
            <button
              type="button"
              className={editTool}
              disabled={disabled || !canvas.hasStrokes}
              onClick={() => canvas.setErase(!canvas.erase)}
            >
              {canvas.erase ? (
                <>
                  <PencilLine className="size-4" aria-hidden />
                  Draw
                </>
              ) : (
                <>
                  <Eraser className="size-4" aria-hidden />
                  Erase
                </>
              )}
            </button>
            <button
              type="button"
              className={editTool}
              disabled={disabled || !canvas.hasStrokes}
              onClick={() => canvas.undo(true)}
            >
              <Trash2 className="size-4" aria-hidden />
              Clear
            </button>
          </div>
          {result && !retryReading ? (
            <button
              type="button"
              className={writingAction}
              onClick={() => canvas.undo(true)}
              disabled={disabled}
            >
              {single ? "Redraw" : "Try again"} <RotateCcw aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              className={writingAction}
              onClick={submit}
              disabled={disabled || !canvas.hasStrokes}
            >
              {check.isPending ? (
                <>
                  <span role="status">Checking…</span>
                  <LoaderCircle className="animate-spin" aria-hidden />
                </>
              ) : (
                <>
                  {check.error || retryReading ? "Retry check" : "Check writing"}
                  <Check aria-hidden />
                </>
              )}
            </button>
          )}
        </div>
        {canvas.erase && (
          <p role="status" className="text-sm text-muted-foreground">
            Eraser on. Choose Draw to switch back to your pen.
          </p>
        )}
        <div ref={feedback} className="empty:hidden min-[23rem]:scroll-mb-4">
          {canvasError && (
            <p role="alert" className="text-destructive">
              {canvasError}
            </p>
          )}
          {check.error && (
            <p role="alert" className="text-destructive">
              {writingError(check.error, "Couldn’t check your writing. Your drawing is still here.")}
            </p>
          )}
          {result && (
            <div
              role="status"
              className="space-y-1 border-t pt-2 [overflow-wrap:anywhere] min-[23rem]:space-y-2 min-[23rem]:pt-4"
            >
              {result.mode === "kanji" ? (
                <KanjiReading reading={result.reading} target={prompt.text} empty={result.empty} />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-x-4 font-semibold">
                    <h3>Feedback</h3>
                    {result.grade && <span className="text-primary">Grade {result.grade}</span>}
                    {result.accuracy != null && <span>{result.accuracy.toFixed(1)}% accuracy</span>}
                  </div>
                  {recognized && (
                    <p>
                      Recognized　
                      <span lang="ja" className="font-medium">
                        {recognized}
                      </span>
                    </p>
                  )}
                  <p className="whitespace-pre-wrap">{result.feedback}</p>
                </>
              )}
              <button type="button" className={tool} disabled={disabled} onClick={refresh}>
                Next {prompt.mode}
                <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function PracticeTab({ mode, userId, active }: { mode: WritingMode; userId: string; active: boolean }) {
  const query = useDrawingPractice(mode, userId, active)
  useLessonTopic(active ? query.data?.text : undefined)
  const refresh = () => {
    void query.refetch({ cancelRefetch: false })
  }
  return (
    <TabsContent value={mode} forceMount hidden={!active} className="mt-0">
      {query.isError && (
        <div className="flex flex-wrap items-center gap-x-3 px-4 py-2">
          <p role="alert" className="text-destructive">
            {writingError(query.error, `Couldn’t load a new ${mode}.`)}
          </p>
          <button className={tool} onClick={refresh} disabled={query.isFetching}>
            Try loading again
          </button>
        </div>
      )}
      {query.data ? (
        <Worksheet
          key={query.dataUpdatedAt}
          prompt={query.data}
          active={active}
          loading={query.isFetching}
          refresh={refresh}
        />
      ) : (
        query.isFetching && (
          <p role="status" className="flex min-h-52 items-center justify-center gap-3">
            <LoaderCircle aria-hidden className="size-5 animate-spin" />
            Loading {mode}…
          </p>
        )
      )}
    </TabsContent>
  )
}

export function DrawingStudy() {
  const { isLoaded, userId } = useAuth()
  const [mode, setMode] = useState("kanji")
  if (!isLoaded) return <p role="status">Loading handwriting practice…</p>
  if (!userId) return <p role="alert">Sign in to practice handwriting.</p>

  return (
    <Tabs key={userId} value={mode} onValueChange={setMode} className="mx-auto max-w-5xl border bg-card">
      <TabsList aria-label="Writing practice" className="grid grid-cols-3 gap-0">
        {writingModes.map((value) => (
          <TabsTrigger
            value={value}
            key={value}
            className="min-h-11 capitalize transition-none sm:min-h-12 sm:text-base"
          >
            {value}
          </TabsTrigger>
        ))}
      </TabsList>
      {writingModes.map((value) => (
        <PracticeTab key={value} mode={value} active={mode === value} userId={userId} />
      ))}
    </Tabs>
  )
}
