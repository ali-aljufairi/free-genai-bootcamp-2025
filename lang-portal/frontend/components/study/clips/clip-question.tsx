"use client"

import { type Ref } from "react"
import { ArrowRight, Check, ChevronLeft, CircleCheck, CircleX, X } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import type { Prompt } from "../practice/session"
import { FuriganaSelect, ReadingText } from "../furigana"
import { ClipPlayer } from "./clip-player"
import { useClipAutoplay } from "./video-player"

type Props = {
  prompt: Prompt
  index: number
  total: number
  answer?: number
  finishLabel: string
  title: Ref<HTMLHeadingElement>
  next: Ref<HTMLButtonElement>
  pick: (i: number) => void
  onNext: () => void
  onSettings?: () => void
}

export function ClipQuestionView({
  prompt,
  index,
  total,
  answer,
  finishLabel,
  title,
  next,
  pick,
  onNext,
  onSettings,
}: Props) {
  const [autoplay, setAutoplay] = useClipAutoplay()
  const answered = answer !== undefined
  const correct = answer === prompt.correct
  const reading = prompt.clipType === "word_reading"
  const line = prompt.clipType === "cloze" || prompt.clipType === "meaning"
  const question =
    prompt.clipType === "cloze" ? "Which word fills the gap?" : prompt.passage || prompt.prompt[0]
  const mark = correct ? "text-[var(--success)]" : "text-destructive"
  if (!prompt.clip) return null
  return (
    <section aria-labelledby="clip-prompt" className="min-w-0">
      <div className="flex items-center gap-4 text-sm font-medium sm:gap-6">
        <button
          type="button"
          onClick={onSettings}
          aria-label="Practice settings"
          className="inline-flex min-h-11 items-center gap-1 text-primary hover:underline"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Clips
        </button>
        <progress
          max={total}
          value={index + Number(answered)}
          aria-label="Questions answered"
          className="h-1.5 min-w-0 flex-1 appearance-none overflow-hidden bg-muted accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
        />
        <span className="tabular-nums text-muted-foreground">
          <b className="text-foreground">{index + 1}</b> of {total}
        </span>
      </div>
      <div className="mb-4 mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 sm:mb-6 sm:mt-4">
        <h1
          ref={title}
          id="clip-prompt"
          tabIndex={-1}
          className="min-w-0 scroll-mt-16 text-[clamp(1.5rem,2.75cqw,2.75rem)] font-bold leading-tight tracking-tight wrap-anywhere outline-none"
        >
          <ReadingText hidden={reading && !answered} text={question} />
        </h1>
        <div className="flex min-w-0 flex-nowrap items-center justify-between gap-x-2 whitespace-nowrap text-xs @min-[310px]:gap-x-5 @min-[310px]:text-sm">
          <label className="inline-flex min-h-11 items-center gap-2 font-medium">
            <Switch checked={autoplay} onCheckedChange={setAutoplay} aria-label="Autoplay clips" />
            Autoplay
          </label>
          <label className="inline-flex min-h-11 min-w-0 items-center gap-1 font-medium">
            Furigana
            <FuriganaSelect className="h-11 min-w-0 cursor-pointer bg-background text-primary" />
          </label>
        </div>
      </div>
      <div className="grid min-w-0 items-start gap-4 @min-[880px]:grid-cols-[minmax(0,1.52fr)_minmax(0,1fr)] @min-[880px]:gap-[clamp(1.5rem,3.2cqw,3.5rem)]">
        <div className="min-w-0">
          <ClipPlayer clip={prompt.clip} autoplay={autoplay} />
        </div>
        <div className="min-w-0">
          {line && (
            <p
              className="mb-4 text-[clamp(1.25rem,1.6cqw,1.8rem)] leading-loose font-medium wrap-anywhere"
              lang="ja"
            >
              <ReadingText text={prompt.prompt[0]} />
            </p>
          )}
          <ol aria-label="Answer choices" className="border-b border-border">
            {prompt.options.map((text, i) => {
              const good = answered && prompt.correct === i
              const wrong = answered && answer === i && !correct
              const Icon = good ? Check : wrong ? X : ArrowRight
              const ja = /[\u3040-\u30ff\u3400-\u9fff]/.test(text)
              return (
                <li className="border-t border-border" key={i}>
                  <button
                    type="button"
                    className={`group flex min-h-16 w-full items-center gap-3 border-l-[3px] px-2 py-3 text-left enabled:hover:bg-secondary enabled:hover:text-primary @min-[880px]:min-h-[clamp(5rem,6.6cqw,7.5rem)] @min-[880px]:gap-4 @min-[880px]:px-3 ${good ? "border-[var(--success)] bg-[var(--success)]/5 text-[var(--success)]" : wrong ? "border-destructive bg-destructive/5 text-destructive" : "border-transparent enabled:hover:border-primary"}`}
                    disabled={answered}
                    onClick={() => pick(i)}
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-sm border border-border bg-background text-sm font-semibold tabular-nums group-enabled:group-hover:border-primary">
                      {i + 1}
                    </span>
                    <span
                      lang={ja ? "ja" : "en"}
                      className="min-w-0 flex-1 text-[clamp(1.1rem,1.55cqw,1.65rem)] leading-relaxed font-medium wrap-anywhere"
                    >
                      <ReadingText text={text} hidden={reading && !answered} />
                    </span>
                    <Icon
                      className={`size-5 shrink-0 ${answered && !good && !wrong ? "invisible" : ""}`}
                      aria-hidden
                    />
                    {(good || wrong) && (
                      <span className="sr-only">{good ? "Correct answer" : "Your answer"}</span>
                    )}
                  </button>
                </li>
              )
            })}
          </ol>
          {answered && (
            <div className="mt-5 space-y-4 wrap-anywhere">
              <div role="status">
                <strong className={`flex items-center gap-2 text-lg ${mark}`}>
                  {correct ? (
                    <CircleCheck className="size-5 shrink-0" aria-hidden />
                  ) : (
                    <CircleX className="size-5 shrink-0" aria-hidden />
                  )}
                  <span>
                    {correct ? (
                      "Correct!"
                    ) : (
                      <>
                        The answer is <ReadingText text={prompt.options[prompt.correct]} />.
                      </>
                    )}
                  </span>
                </strong>
                {prompt.explanation && (
                  <p className="mt-2 text-lg leading-relaxed whitespace-pre-line">
                    <ReadingText text={prompt.explanation} />
                  </p>
                )}
              </div>
              <button ref={next} type="button" className="action w-full justify-between" onClick={onNext}>
                {index === total - 1 ? finishLabel : "Next question"}{" "}
                <ArrowRight className="size-5" aria-hidden />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
