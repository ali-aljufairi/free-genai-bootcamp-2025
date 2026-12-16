import { useLessonTopic } from "@/components/coach/lesson-context"
import { useCallback, useEffect, useRef, useState } from "react"
import { useStudySound } from "@/components/study/sound-toggle"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { ArrowRight, Check, Clock3, SlidersHorizontal, X } from "lucide-react"
import { AudioPlayer } from "@/components/vocabulary/audio-player"
import { ClipQuestionView } from "@/components/study/clips/clip-question"
import { ReadingText } from "@/components/study/furigana"
import type { Prompt } from "./session"

type Props = {
  prompt: Prompt
  index: number
  total: number
  cards: boolean
  target: number
  finishLabel?: string
  passagePosition?: { current: number; total: number }
  answer?: number
  onPick: (option: number) => void
  onNext: () => void
  onSettings?: () => void
}

function Pace({ seconds }: { seconds: number }) {
  const [remaining, setRemaining] = useState(seconds)
  useEffect(() => {
    const end = Date.now() + seconds * 1000
    const interval = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setRemaining(left)
      if (!left) window.clearInterval(interval)
    }, 250)
    return () => window.clearInterval(interval)
  }, [seconds])
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <Clock3 className="size-4" />
      {remaining ? `${remaining}s` : <span role="status">Overtime</span>}
    </span>
  )
}

export function Question({
  prompt,
  index,
  total,
  cards,
  target,
  finishLabel = "Save and finish",
  passagePosition,
  answer,
  onPick,
  onNext,
  onSettings,
}: Props) {
  const answered = answer !== undefined
  const marker = prompt.prompt[0]?.match(/^\[\d+\]$/)?.[0]
  const blank = marker && prompt.passage?.includes(marker) ? marker : undefined
  useLessonTopic(
    [
      prompt.prompt.join(" · "),
      answered ? "My choice: " + prompt.options[answer] : undefined,
      answered ? "Correct answer: " + prompt.options[prompt.correct] : undefined,
      answered ? prompt.explanation : undefined,
      "Choices: " + prompt.options.join(" / "),
      prompt.passage,
    ]
      .filter(Boolean)
      .join("\n"),
  )
  const success = prompt.correct === answer
  const play = useStudySound()
  const pick = useCallback(
    (choice: number) => {
      if (answered) return
      play(choice === prompt.correct ? "correct" : "wrong")
      onPick(choice)
    },
    [answered, onPick, play, prompt.correct],
  )
  const next = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const passage = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const element = answered ? next.current : (passage.current ?? title.current)
    if (!element) return
    element.focus({ preventScroll: true })
    if (answered && !prompt.clip) return
    element.scrollIntoView({
      block: element === passage.current || (prompt.clip && !answered) ? "start" : "nearest",
    })
  }, [answered, index, prompt.clip])

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        answered ||
        (event.target instanceof Element &&
          event.target.closest(
            'input, select, textarea, [contenteditable], [role="dialog"], [role="alertdialog"]',
          ))
      )
        return
      const choice = Number(event.key) - 1
      if (prompt.options[choice]) {
        event.preventDefault()
        pick(choice)
      }
    }
    window.addEventListener("keydown", keydown)
    return () => window.removeEventListener("keydown", keydown)
  }, [answered, prompt, pick])

  if (prompt.clip)
    return (
      <ClipQuestionView
        {...{ prompt, index, total, answer, finishLabel, title, next, pick, onNext, onSettings }}
      />
    )

  return (
    <section className="min-w-0">
      <div className="mb-3 flex min-h-11 items-center gap-4 text-sm font-medium tabular-nums sm:mb-4">
        <span>
          {index + 1} of {total}
        </span>
        <progress
          className="h-1.5 min-w-0 flex-1 appearance-none overflow-hidden bg-muted accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
          aria-label="Questions answered"
          value={index + Number(answered)}
          max={total}
        />
        {target > 0 && !answered && <Pace seconds={target} />}
        {onSettings && (
          <button
            type="button"
            onClick={onSettings}
            className="flex min-h-11 min-w-11 items-center justify-center gap-2 text-primary hover:underline"
            aria-label="Practice settings"
          >
            <SlidersHorizontal className="size-5" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        )}
      </div>
      <div
        className={
          cards
            ? "grid grid-cols-1 items-start gap-4 border-y border-border sm:gap-8 md:grid-cols-[43%_1fr]"
            : "grid gap-4 border-y border-border py-5 sm:gap-6 sm:py-6 md:grid-cols-2 md:gap-12"
        }
      >
        {cards ? (
          <div className="flex min-w-0 items-center justify-center gap-4 bg-[var(--blue)] px-4 py-3 text-[var(--paper)] sm:px-7 sm:py-6 md:min-h-96 md:flex-col md:py-10">
            <div
              ref={title}
              role="heading"
              aria-level={2}
              tabIndex={-1}
              className="min-w-0 flex-1 content-center space-y-2 text-center wrap-anywhere outline-none md:flex-none"
            >
              {prompt.prompt.map((part, i) => (
                <p
                  key={i}
                  lang={/[\u3040-\u30ff\u3400-\u9fff]/.test(part) ? "ja" : "en"}
                  className={
                    i
                      ? "text-lg font-medium sm:text-2xl"
                      : part.length < 4
                        ? "font-serif text-5xl font-bold sm:text-7xl"
                        : part.length < 12
                          ? "text-3xl font-semibold sm:text-4xl"
                          : "text-xl font-medium sm:text-2xl"
                  }
                >
                  {part}
                </p>
              ))}
              {prompt.audio && (
                <AudioPlayer
                  key={prompt.id}
                  audioPath={prompt.audio.path}
                  text={prompt.audio.text}
                  className="mt-2 size-11 bg-[var(--sun)] text-[var(--ink)] hover:bg-[var(--paper)] [&_svg]:text-[var(--ink)]"
                />
              )}
            </div>
            <LearnerMochi
              width={215}
              height={192}
              alt=""
              pose={!answered ? "hello" : success ? "cheer" : "think"}
              className="w-[34%] max-w-48 md:w-1/2"
            />
          </div>
        ) : (
          <div className="min-w-0 space-y-5 wrap-anywhere whitespace-pre-line" lang="ja">
            {passagePosition && (
              <p lang="en" className="text-sm font-medium text-muted-foreground">
                Passage question {passagePosition.current} of {passagePosition.total}
              </p>
            )}
            {blank && (
              <a
                href="#practice-blank"
                lang="en"
                className="inline-block font-semibold text-primary underline"
              >
                Find blank {blank}
              </a>
            )}
            {prompt.passage && (
              <p ref={passage} tabIndex={-1} className="scroll-mt-24 text-lg leading-[2] outline-none">
                {blank ? (
                  <>
                    <ReadingText text={prompt.passage.slice(0, prompt.passage.indexOf(blank))} />
                    <mark
                      id="practice-blank"
                      tabIndex={-1}
                      className="scroll-mt-20 bg-[var(--sun)] px-1 font-bold text-[var(--ink)] underline"
                    >
                      {blank}
                    </mark>
                    <ReadingText text={prompt.passage.slice(prompt.passage.indexOf(blank) + blank.length)} />
                    <a
                      href="#practice-choices"
                      lang="en"
                      className="ml-2 text-sm text-primary underline md:hidden"
                    >
                      Choices for {blank}
                    </a>
                  </>
                ) : (
                  <ReadingText text={prompt.passage} />
                )}
              </p>
            )}
            <h2
              ref={title}
              tabIndex={-1}
              className={blank ? "sr-only" : "text-xl leading-[2] font-semibold outline-none sm:text-2xl"}
            >
              <ReadingText text={prompt.prompt[0]} />
            </h2>
          </div>
        )}
        <div
          id="practice-choices"
          tabIndex={-1}
          className={
            cards
              ? "min-w-0 pb-6 md:py-9 md:pr-7"
              : blank
                ? "min-w-0 scroll-mt-16 md:sticky md:top-16 md:self-start"
                : "min-w-0"
          }
        >
          {blank && (
            <h2 className="mb-3 text-xl font-semibold">
              Choose the answer for{" "}
              <a href="#practice-blank" className="text-primary underline">
                {blank}
              </a>
            </h2>
          )}
          {cards && (
            <h2 className="mb-4 text-2xl font-semibold tracking-tight sm:text-3xl">Choose the match</h2>
          )}
          <ol className="border-b border-border">
            {prompt.options.map((option, i) => {
              const match = answered && prompt.correct === i
              const missed = answered && answer === i && !success
              const Icon = match ? Check : missed ? X : ArrowRight
              return (
                <li key={i} className="border-t border-border">
                  <button
                    type="button"
                    className={`group flex min-h-14 w-full items-center gap-3 py-2 text-left text-lg leading-[2] enabled:hover:text-primary sm:gap-5 ${match ? "text-[var(--success)]" : missed ? "text-destructive" : ""}`}
                    disabled={answered}
                    onClick={() => pick(i)}
                  >
                    <span className="text-sm font-medium tabular-nums text-muted-foreground">{i + 1}</span>
                    <span
                      className="min-w-0 flex-1 wrap-anywhere"
                      lang={/[\u3040-\u30ff\u3400-\u9fff]/.test(option) ? "ja" : "en"}
                    >
                      <ReadingText text={option} hidden={cards && !answered} />
                    </span>
                    <Icon
                      className={`size-5 shrink-0 ${answered && !match && !missed ? "invisible" : ""}`}
                      aria-hidden
                    />
                    {match ? (
                      <span className="sr-only">Correct answer</span>
                    ) : missed ? (
                      <span className="sr-only">Your answer</span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ol>
          <div className="min-h-32">
            {answered && (
              <div className="space-y-2 pt-2 wrap-anywhere sm:space-y-4 sm:pt-5">
                <div role="status">
                  <strong className={success ? "text-[var(--success)]" : "text-destructive"}>
                    {success ? "Correct!" : `The answer is ${prompt.options[prompt.correct]}.`}
                  </strong>
                  {prompt.explanation && (
                    <p
                      className={
                        cards ? "ml-2 inline leading-relaxed" : "mt-2 leading-relaxed whitespace-pre-line"
                      }
                    >
                      <ReadingText text={prompt.explanation} />
                    </p>
                  )}
                </div>
                <button type="button" ref={next} className="action w-full sm:w-auto" onClick={onNext}>
                  {index === total - 1 ? finishLabel : cards ? "Next card" : "Next question"}{" "}
                  <ArrowRight className="size-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
