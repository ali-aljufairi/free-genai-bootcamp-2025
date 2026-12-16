import { useLessonTopic } from "@/components/coach/lesson-context"
import { useCallback, useEffect, useRef, useState } from "react"
import { useStudySound } from "@/components/study/sound-toggle"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { ArrowRight, Check, Clock3, SlidersHorizontal, X } from "lucide-react"
import { AudioPlayer } from "@/components/vocabulary/audio-player"
import { ClipQuestionView } from "@/components/study/clips/clip-question"
import { ReadingText } from "@/components/study/furigana"
import { Feedback } from "./feedback"
import { PassageQuestion } from "./passage"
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
      {remaining ? `${remaining}s` : "Overtime"}
    </span>
  )
}

function CardReveal({
  reveal,
  answer,
  success,
}: {
  reveal: NonNullable<Prompt["reveal"]>
  answer: number
  success: boolean
}) {
  const correct = reveal.correct
  const picked = success ? undefined : reveal.choices[answer]
  const written = correct.kanji || correct.character
  const reading = correct.kana !== written ? correct.kana : undefined
  const pickedName = [picked?.kanji || picked?.character, picked?.kana].filter(Boolean).join(" · ")
  const pickedMeaning = picked?.english || picked?.meanings
  const meaning = [correct.part_of_speech, correct.english || correct.meanings].filter(Boolean).join(" · ")
  return (
    <>
      {(written || reading || meaning) && (
        <p>
          {(written || reading) && (
            <span lang="ja" className="font-semibold">
              {[written, reading].filter(Boolean).join(" · ")}
            </span>
          )}
          {meaning && (
            <>
              {written || reading ? " — " : ""}
              {meaning}
            </>
          )}
        </p>
      )}
      {(correct.onyomi || correct.kunyomi) && (
        <p>
          {correct.onyomi && (
            <>
              On’yomi reading <span lang="ja">{correct.onyomi}</span>
            </>
          )}
          {correct.onyomi && correct.kunyomi && " · "}
          {correct.kunyomi && (
            <>
              Kun’yomi reading <span lang="ja">{correct.kunyomi}</span>
            </>
          )}
        </p>
      )}
      {pickedName && (
        <p>
          You picked <span lang="ja">{pickedName}</span>
          {pickedMeaning && ` — ${pickedMeaning}`}
        </p>
      )}
    </>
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
  const hasPassage = !cards && Boolean(prompt.passage)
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
  useEffect(() => {
    const element = title.current
    if (!element) return
    element.focus({ preventScroll: true })
    const visible = element.getBoundingClientRect()
    const viewport = element.closest("main")?.getBoundingClientRect()
    if (
      visible.top < Math.max(0, viewport?.top ?? 0) ||
      visible.bottom > Math.min(window.innerHeight, viewport?.bottom ?? window.innerHeight)
    ) {
      element.scrollIntoView({ block: "nearest", behavior: "instant" })
    }
  }, [index, prompt.id])
  useEffect(() => {
    if (prompt.clip && answered) {
      next.current?.focus({ preventScroll: true })
      next.current?.scrollIntoView({ block: "nearest" })
    }
  }, [answered, prompt.clip])

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (event.target instanceof Element &&
          event.target.closest(
            'input, select, textarea, [contenteditable], dialog, [role="dialog"], [role="alertdialog"]',
          ))
      )
        return
      if (answered) {
        if (
          !prompt.clip &&
          (event.key === "ArrowRight" ||
            (event.key === "Enter" &&
              !(
                event.target instanceof Element &&
                event.target.closest('a, button:not([aria-disabled="true"])')
              )))
        ) {
          event.preventDefault()
          onNext()
        }
        return
      }
      const choice = Number(event.key) - 1
      if (prompt.options[choice]) {
        event.preventDefault()
        pick(choice)
      }
    }
    window.addEventListener("keydown", keydown)
    return () => window.removeEventListener("keydown", keydown)
  }, [answered, prompt, pick, onNext])

  if (prompt.clip)
    return (
      <ClipQuestionView
        {...{ prompt, index, total, answer, finishLabel, title, next, pick, onNext, onSettings }}
      />
    )

  const feedback = (
    <div
      className={
        cards
          ? "min-h-12 min-w-0 wrap-anywhere md:col-start-2 md:pr-6"
          : `min-w-0 wrap-anywhere ${answered ? (hasPassage ? "pb-14 lg:pb-3" : "pb-14 md:pb-3") : ""}`
      }
      role={!cards && answered ? "region" : undefined}
      aria-label={!cards && answered ? "Answer feedback" : undefined}
    >
      <div role="status" aria-atomic="true">
        {answered && (
          <>
            <strong className={success ? "text-[var(--success)]" : "text-destructive"}>
              {success ? "Correct!" : `The answer is ${prompt.options[prompt.correct]}.`}
            </strong>
            {prompt.reveal && (
              <div className="sr-only">
                <CardReveal reveal={prompt.reveal} answer={answer} success={success} />
              </div>
            )}
            <Feedback prompt={prompt} />
          </>
        )}
      </div>
    </div>
  )

  return (
    <section className="isolate min-w-0" data-quiz-surface={!cards || undefined}>
      <div className="mb-3 flex items-center gap-4 text-sm font-medium tabular-nums sm:mb-4">
        <span>
          {index + 1} of {total}
        </span>
        <progress
          className="h-1.5 min-w-0 flex-1 appearance-none overflow-hidden bg-muted accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
          aria-label="Questions answered"
          value={index + Number(answered)}
          max={total}
        />
        {target > 0 && <span className="w-24 shrink-0">{!answered && <Pace seconds={target} />}</span>}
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
            ? "grid min-w-0 items-start gap-3 border-y border-border md:grid-cols-[43%_minmax(0,1fr)] md:gap-x-8"
            : hasPassage
              ? "grid min-w-0 items-start gap-3 border-y border-border pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-2"
              : "grid min-w-0 items-start gap-3 border-y border-border pt-3 md:grid-cols-2 md:gap-x-10"
        }
      >
        {cards ? (
          <div className="min-w-0 bg-[var(--blue)] px-4 pt-3 text-[var(--paper)] md:row-span-3 md:self-stretch md:px-6 md:pt-8">
            <div className="flex min-w-0 items-center justify-center gap-3 md:flex-col">
              <div
                ref={title}
                role="heading"
                aria-level={2}
                tabIndex={-1}
                className="min-w-0 flex-1 space-y-1 text-center wrap-anywhere outline-none md:flex-none"
              >
                {prompt.prompt.map((part, i) => (
                  <p
                    key={i}
                    lang={/[\u3040-\u30ff\u3400-\u9fff]/.test(part) ? "ja" : "en"}
                    className={
                      i
                        ? "text-lg font-medium sm:text-2xl"
                        : part.length < 4
                          ? "font-serif text-4xl font-bold md:text-7xl"
                          : part.length < 12
                            ? "text-3xl font-semibold sm:text-4xl"
                            : "text-xl font-medium sm:text-2xl"
                    }
                  >
                    {part}
                  </p>
                ))}
              </div>
              {prompt.audio && (
                <AudioPlayer
                  key={prompt.id}
                  audioPath={prompt.audio.path}
                  text={prompt.audio.text}
                  className="size-11 shrink-0 bg-[var(--sun)] text-[var(--ink)] hover:bg-[var(--paper)] [&_svg]:text-[var(--ink)]"
                />
              )}
              <LearnerMochi
                width={215}
                height={192}
                alt=""
                pose={!answered ? "hello" : success ? "cheer" : "think"}
                className="h-auto w-16 shrink-0 md:w-40"
              />
            </div>
            <div
              className="mt-2 h-16 overflow-auto overscroll-contain text-sm leading-5 wrap-anywhere md:mt-4 md:h-24 md:text-base"
              tabIndex={answered && prompt.reveal ? 0 : undefined}
              aria-label={answered && prompt.reveal ? "Card details" : undefined}
              role={answered && prompt.reveal ? "region" : undefined}
            >
              {answered && prompt.reveal && (
                <CardReveal reveal={prompt.reveal} answer={answer} success={success} />
              )}
            </div>
          </div>
        ) : prompt.passage ? (
          <PassageQuestion
            text={prompt.passage}
            stem={prompt.prompt[0]}
            title={title}
            position={passagePosition}
          />
        ) : (
          <h2
            ref={title}
            tabIndex={-1}
            lang="ja"
            className="min-w-0 text-xl leading-relaxed font-semibold wrap-anywhere whitespace-pre-line outline-none sm:text-2xl"
          >
            <ReadingText text={prompt.prompt[0]} />
          </h2>
        )}
        <div
          className={
            cards
              ? "contents"
              : hasPassage
                ? "contents lg:col-start-2 lg:row-start-2 lg:grid lg:min-w-0 lg:gap-2"
                : "contents md:col-start-2 md:grid md:min-w-0 md:gap-3"
          }
        >
          <div className={cards ? "min-w-0 md:col-start-2 md:pt-4 md:pr-6" : "min-w-0"}>
            {cards && (
              <h2 className="mb-2 text-lg font-semibold tracking-tight md:text-2xl">Choose the match</h2>
            )}
            <ol aria-label="Answer choices" className="border-b border-border">
              {prompt.options.map((option, i) => {
                const match = answered && prompt.correct === i
                const missed = answered && answer === i && !success
                const Icon = match ? Check : missed ? X : ArrowRight
                return (
                  <li key={i} className="border-t border-border">
                    <button
                      type="button"
                      className={`flex min-h-12 w-full scroll-mb-16 items-center gap-3 px-0.5 py-2 text-left text-lg sm:gap-5 lg:scroll-mb-0 ${match ? "text-[var(--success)]" : missed ? "text-destructive" : !answered ? "hover:text-primary" : ""}`}
                      aria-disabled={answered || undefined}
                      onClick={() => pick(i)}
                    >
                      <span className="text-sm font-medium tabular-nums text-muted-foreground">{i + 1}</span>
                      <span
                        className="min-w-0 flex-1 wrap-anywhere"
                        lang={/[\u3040-\u30ff\u3400-\u9fff]/.test(option) ? "ja" : "en"}
                      >
                        <ReadingText text={option} hidden={cards} />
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
          </div>
          {cards && feedback}
          <div
            className={`sticky bottom-0 z-10 min-w-0 bg-background pb-2 ${hasPassage ? "lg:static" : "md:static"} ${cards ? "md:col-start-2" : ""}`}
          >
            <button
              type="button"
              ref={next}
              className="inline-flex min-h-12 w-full items-center justify-between gap-3 rounded-sm bg-primary px-4 py-2 text-left font-semibold text-primary-foreground hover:enabled:bg-primary/90 disabled:opacity-60 min-[640px]:w-52"
              disabled={!answered}
              onClick={onNext}
            >
              {!answered
                ? "Choose an answer"
                : index === total - 1
                  ? finishLabel
                  : cards
                    ? "Next card"
                    : "Next question"}
              <ArrowRight className="size-5 shrink-0" aria-hidden />
            </button>
          </div>
          {!cards && feedback}
        </div>
      </div>
    </section>
  )
}
