"use client"

import Link from "next/link"
import { useAuth } from "@clerk/nextjs"
import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight } from "lucide-react"
import { useApiClient } from "@/hooks/useApiClient"
import { useShareLearning } from "@/hooks/use-learning-summary"
import { Switch } from "@/components/ui/switch"
import { learningSummary } from "@/lib/learning-summary"
import { ReadingText } from "@/components/study/furigana"
import { StudyAction } from "@/components/dashboard/study-action"
import { activityLink } from "@/components/dashboard/dashboard-data"

export default function LearningHistory() {
  const { userId } = useAuth()
  const client = useApiClient()
  const [sharing, setSharing] = useShareLearning()
  const history = useQuery({
    queryKey: ["dashboard", userId, "learning"],
    enabled: !!userId,
    queryFn: async ({ signal }) =>
      learningSummary.parse(await client.get("/api/langportal/dashboard/learning", { signal })),
    staleTime: 30_000,
    retry: false,
  })
  const data = history.data
  return (
    <div className="mx-auto max-w-4xl pb-8">
      <Link className="inline-flex min-h-11 items-center gap-2 text-sm text-primary" href="/dashboard">
        <ArrowLeft className="size-4" aria-hidden />
        Today
      </Link>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Learning history</h1>
        <span className="text-muted-foreground">Last 30 days</span>
      </div>
      {history.isError || history.isPaused ? (
        <p role="alert">
          Couldn’t load your learning history.{" "}
          <button className="min-h-11 text-primary underline" onClick={() => void history.refetch()}>
            Retry
          </button>
        </p>
      ) : !data ? (
        <p role="status">Loading your history…</p>
      ) : (
        <>
          {data.activity.length ? (
            <table className="w-full table-fixed text-left text-sm tabular-nums sm:text-base">
              <caption className="sr-only">Saved sessions and graded answers by activity</caption>
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="w-[44%] pb-2 font-medium">
                    Activity
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    Sessions
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    Correct
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.activity.map((row) => {
                  const target = activityLink({ type: row.subject, name: "" })
                  return (
                    <tr key={row.subject} className="border-t border-border">
                      <th scope="row" className="font-semibold">
                        <StudyAction
                          className="inline-flex min-h-14 items-center gap-2 text-primary hover:underline"
                          target={target}
                        >
                          {target.title}
                          <ArrowRight className="size-4 shrink-0" aria-hidden />
                        </StudyAction>
                      </th>
                      <td className="text-right">{row.sessions}</td>
                      <td className="text-right">
                        {row.answers ? (
                          row.correct + " / " + row.answers
                        ) : (
                          <span className="text-muted-foreground">
                            <span aria-hidden>—</span>
                            <span className="sr-only">No graded answers</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <p className="border-t border-border py-5">
              No saved sessions in the last 30 days.{" "}
              <Link className="text-primary underline" href="/study">
                Start studying
              </Link>
            </p>
          )}
          {data.terms.length > 0 && (
            <section className="mt-7" aria-labelledby="practice-again">
              <h2 id="practice-again" className="text-xl font-semibold">
                Worth another look
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Recently practiced words and kanji you’ve missed at least twice. Counts include all past
                attempts.
              </p>
              <ul className="mt-3 divide-y divide-border border-t border-border">
                {data.terms.map((r, i) => (
                  <li key={i} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 py-1">
                    <Link
                      href={"/vocabulary?q=" + encodeURIComponent(r.term)}
                      className="inline-flex min-h-11 items-center gap-3 text-xl font-medium text-primary hover:underline"
                    >
                      <span lang="ja">
                        <ReadingText text={r.term} />
                      </span>
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                    <span className="text-sm tabular-nums">
                      Missed {r.misses} of {r.attempts}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <section className="mt-8 border-t border-border pt-4" aria-labelledby="personalization">
        <div className="flex items-center justify-between gap-4">
          <h2 id="personalization" className="text-lg font-semibold">
            <label className="inline-flex min-h-11 items-center" htmlFor="share-summary">
              Share this summary with AI tutors
            </label>
          </h2>
          <Switch
            id="share-summary"
            checked={sharing}
            onCheckedChange={setSharing}
            aria-describedby="summary-privacy"
          />
        </div>
        <p id="summary-privacy" className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          When you ask a question on this browser, Ask Mochi (OpenAI) and Chat tutor (Groq) can use the totals
          and practice terms shown here. This summary excludes messages, transcripts, show titles and video.
          Turning it off stops future sharing of the summary.
        </p>
        <p role="status" className="mt-2 text-sm">
          {sharing ? "On for this account in this browser." : "Off. Your study history is still saved."}
        </p>
      </section>
    </div>
  )
}
