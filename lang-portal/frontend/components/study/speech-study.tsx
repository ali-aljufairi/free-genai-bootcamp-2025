"use client"

import { VoiceSaveRetry } from "@/components/study/voice-save-retry"
import { Translation } from "@/components/study/translation"
import { useLessonTopic } from "@/components/coach/lesson-context"
import { useState } from "react"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import Image from "next/image"
import { ArrowRight, Check, Loader2, Mic, RefreshCw, RotateCcw, Square } from "lucide-react"
import { useSpeechStudy } from "@/hooks/api/use-speech-study"
import { Markdown } from "@/components/ui/markdown"

interface SpeechStudyProps {
  onComplete: () => void
}

const ideas = [
  ["窓辺の猫", "A cat by the window", "What can the cat see outside?"],
  ["雨の日の駅", "A station in the rain", "Who’s waiting on the platform?"],
  ["夏祭りの夜", "A summer festival at night", "What can you see, hear and smell?"],
  ["桜の下で", "Under the cherry blossoms", "Who’s having a picnic?"],
]

function Loading({ children }: { children: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-muted-foreground">
      <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden />
      {children}
    </span>
  )
}

export function SpeechStudy({ onComplete }: SpeechStudyProps) {
  const [idea, setIdea] = useState(0)
  const {
    phase,
    saved,
    retrySave,
    transcription,
    analysisResult,
    generatedImage,
    includeImage,
    setIncludeImage,
    recordingTime,
    levels,
    audioUrl,
    error,
    startRecording,
    stopRecording,
  } = useSpeechStudy()
  const recording = phase === "recording"
  const ready = phase === "idle" || phase === "done"
  const [japanese, english, prompt] = ideas[idea]
  useLessonTopic(transcription ? undefined : japanese + " · " + prompt)

  return (
    <section className="mx-auto max-w-5xl" aria-label="Spoken description practice">
      <div className="grid items-stretch gap-6 border-y border-border md:grid-cols-[46%_1fr] md:gap-10">
        {transcription ? (
          <div className="min-w-0 bg-secondary p-5 md:p-9">
            <h2 className="font-semibold text-primary">Your transcript</h2>
            <p
              className="mt-3 text-xl leading-relaxed font-medium wrap-anywhere whitespace-pre-wrap sm:text-2xl"
              lang="ja"
            >
              {transcription}
            </p>
          </div>
        ) : (
          <div className="relative flex min-w-0 flex-col justify-between bg-[var(--blue)] px-5 pt-5 pb-2 text-[var(--paper)] sm:px-8 sm:pt-8 md:pb-6">
            <div aria-live="polite">
              <h2 lang="ja" className="text-[clamp(1.65rem,4vw,2.75rem)] leading-snug font-bold">
                {japanese}
              </h2>
              <p className="mt-1 text-xl font-medium text-[var(--sun)] sm:text-2xl">
                <Translation>{english}</Translation>
              </p>
              <p className="mt-2 text-base sm:text-lg">{prompt}</p>
            </div>
            <div className="mt-1 flex items-end justify-between gap-1">
              <button
                type="button"
                disabled={!ready}
                onClick={() => setIdea((current) => (current + 1) % ideas.length)}
                className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4 hover:decoration-2 focus-visible:outline-white disabled:invisible"
              >
                <RefreshCw className="size-4" aria-hidden />
                Another idea
              </button>
              <LearnerMochi
                alt=""
                width={192}
                height={171}
                pose={recording ? "hello" : "think"}
                className="w-[32%] max-w-32 sm:max-w-44 md:w-[48%]"
              />
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-col justify-center gap-4 pb-6 md:py-9 md:pr-5">
          {!audioUrl ? (
            <>
              <div>
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Describe a scene</h2>
                <p className="mt-2 text-muted-foreground">
                  Use this idea or your own. Speak in Japanese for feedback.
                </p>
              </div>
              <div className="flex items-center gap-5 py-2">
                <span
                  role="timer"
                  aria-label="Recording duration"
                  className="text-4xl font-medium tracking-tight tabular-nums"
                >
                  {Math.floor(recordingTime / 60)}:{String(recordingTime % 60).padStart(2, "0")}
                </span>
                <div aria-hidden className="flex h-12 min-w-0 flex-1 items-center gap-[3px]">
                  {Array.from({ length: 32 }, (_, i) => (
                    <span
                      key={i}
                      style={{ height: `${Math.max(8, (levels[levels.length - 32 + i] ?? 0) * 100)}%` }}
                      className={`flex-1 motion-safe:transition-[height] motion-safe:duration-100 ${recording ? "bg-primary" : "bg-input"}`}
                    />
                  ))}
                </div>
              </div>
              <label className="flex min-h-11 items-center gap-3 font-medium">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-primary"
                  checked={includeImage}
                  disabled={!ready}
                  onChange={(event) => setIncludeImage(event.target.checked)}
                />
                Create an image from my description
              </label>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-semibold tracking-tight">Your recording</h2>
              <audio
                aria-label="Play your recording"
                className="w-full min-w-0"
                src={audioUrl}
                controls
                preload="metadata"
              />
            </>
          )}

          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          {recording ? (
            <button
              type="button"
              className="action bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={stopRecording}
            >
              Stop recording <Square fill="currentColor" aria-hidden />
            </button>
          ) : retrySave ? (
            <VoiceSaveRetry retry={retrySave} leave={onComplete} />
          ) : ready ? (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {saved && (
                <button type="button" className="action grow sm:grow-0" onClick={onComplete}>
                  Complete session <ArrowRight aria-hidden />
                </button>
              )}
              {audioUrl && !transcription && (
                <button type="button" className="action grow" onClick={stopRecording}>
                  Retry transcription <RotateCcw aria-hidden />
                </button>
              )}
              <button
                type="button"
                onClick={startRecording}
                className={
                  audioUrl
                    ? "inline-flex min-h-12 items-center gap-2 font-semibold text-primary hover:underline"
                    : "action w-full"
                }
              >
                {audioUrl ? "Record again" : "Start recording"} <Mic className="size-5" aria-hidden />
              </button>
            </div>
          ) : (
            <Loading>
              {phase === "opening"
                ? "Waiting for microphone access…"
                : phase === "transcribing"
                  ? "Transcribing your recording…"
                  : phase === "saving"
                    ? "Saving your session…"
                    : "Reviewing your description…"}
            </Loading>
          )}
          {phase === "done" && saved && (
            <span role="status" className="inline-flex items-center gap-2 text-sm font-medium text-success">
              <Check className="size-4" aria-hidden />
              Session saved
            </span>
          )}
        </div>
      </div>

      {transcription && (
        <div
          className={`grid gap-7 py-7 md:gap-10 ${includeImage ? "md:grid-cols-[minmax(0,1fr)_38%]" : ""}`}
        >
          <section className="min-w-0 max-w-prose wrap-anywhere">
            <h2 className="mb-3 text-2xl font-semibold tracking-tight">Speech feedback</h2>
            {analysisResult === null ? (
              <Loading>Checking your Japanese…</Loading>
            ) : analysisResult ? (
              <Markdown>{analysisResult}</Markdown>
            ) : (
              <p role="status" className="text-muted-foreground">
                Feedback is unavailable for this recording.
              </p>
            )}
          </section>
          {includeImage && (
            <section className="min-w-0">
              <h2 className="mb-3 text-2xl font-semibold tracking-tight">Your scene</h2>
              {generatedImage === null ? (
                <Loading>Drawing your scene…</Loading>
              ) : generatedImage ? (
                <Image
                  src={generatedImage}
                  unoptimized
                  width={768}
                  height={768}
                  alt="Illustration of your spoken description"
                  className="h-auto w-full"
                />
              ) : (
                <p role="status" className="text-muted-foreground">
                  We couldn’t create an image for this description.
                </p>
              )}
            </section>
          )}
        </div>
      )}
    </section>
  )
}
