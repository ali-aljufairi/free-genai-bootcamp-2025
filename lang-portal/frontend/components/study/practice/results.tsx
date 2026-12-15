import { SessionReviewSchedule } from "@/components/dashboard/review-schedule"
import { LearnerMochi, EarnedPoints } from "@/components/coach/mochi-rewards"
import Link from "next/link"
import { Check, RotateCcw, X } from "lucide-react"
import { ClipReplay } from "@/components/study/clips/clip-player"
import { ReadingText } from "@/components/study/furigana"
import type { Prompt, Score } from "./session"

interface ResultsProps {
  session: { prompts: Prompt[] }
  result: Score
  review: boolean
  start: () => void
  reset: () => void
}

export function Results({ session, result, review, start, reset }: ResultsProps) {
  const details = new Map(
    result.results.map((row) => ["card_id" in row ? row.card_id : row.question_id, row]),
  )
  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between gap-4 bg-[var(--ice)] px-5 py-6 text-[var(--ink)] md:px-10">
        <div role="status">
          <p className="flex items-center gap-2">
            <Check className="size-5" />
            Session saved
          </p>
          <h2 tabIndex={-1} className="mt-2 text-3xl font-bold tracking-tight sm:text-5xl">
            {result.correct_count} of {result.total} correct
          </h2>
          {!session.prompts[0]?.clip ? <EarnedPoints points={result.correct_count + result.total} /> : null}
          <SessionReviewSchedule sessionID={result.session_id} />
        </div>
        <LearnerMochi pose="cheer" alt="" width={175} height={155} className="w-1/3 max-w-44" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 sm:justify-start">
        <button className="action w-full justify-center gap-3 sm:w-auto" onClick={start}>
          <RotateCcw className="size-4" /> {review ? "Next review set" : "Practice again"}
        </button>
        <button className="min-h-11 font-semibold text-primary hover:underline" onClick={reset}>
          Change settings
        </button>
        <Link
          className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
          href={review ? "/srs-review" : "/dashboard"}
        >
          {review ? "All reviews" : "Dashboard"}
        </Link>
      </div>
      <h3 className="text-2xl font-semibold tracking-tight">Your answers</h3>
      <ol className="border-b border-border">
        {session.prompts.map((prompt) => {
          const answer = details.get(prompt.id)
          if (!answer) return null
          const Icon = answer.is_correct ? Check : X
          return (
            <li key={prompt.id} className="flex min-w-0 gap-4 border-t border-border py-4">
              <Icon
                className={`mt-1 size-5 shrink-0 ${answer.is_correct ? "text-[var(--success)]" : "text-destructive"}`}
                aria-label={answer.is_correct ? "Correct" : "Incorrect"}
              />
              <div className="min-w-0 space-y-2 wrap-anywhere">
                <p className="text-lg font-semibold">
                  <ReadingText text={prompt.prompt.join(" · ")} />
                </p>
                {!answer.is_correct && (
                  <p className="text-muted-foreground">
                    You chose <ReadingText text={prompt.options[answer.user_answer]} />
                  </p>
                )}
                <p className="font-medium text-[var(--success)]">
                  <ReadingText text={prompt.options[answer.correct_index]} />
                </p>
                {prompt.explanation && (
                  <p className="whitespace-pre-line">
                    <ReadingText text={prompt.explanation} />
                  </p>
                )}
                {prompt.clip ? <ClipReplay clip={prompt.clip} /> : null}
                {prompt.passage && (
                  <details>
                    <summary className="cursor-pointer text-primary">Read passage</summary>
                    <p className="mt-2 leading-loose whitespace-pre-line" lang="ja">
                      <ReadingText text={prompt.passage} />
                    </p>
                  </details>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
