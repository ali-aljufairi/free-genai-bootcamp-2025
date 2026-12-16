"use client"

import { useLessonTopic } from "@/components/coach/lesson-context"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react"
import { ApiError } from "@/lib/api-client"
import { type GrammarPointDetail, useGrammarDetail, useMarkGrammarAsLearned } from "@/hooks/api/useGrammar"
import { InlineError, LibraryLoading, LibraryState } from "@/components/vocabulary/library-controls"
import { positiveInteger } from "@/components/vocabulary/library-navigation"
import styles from "@/components/vocabulary/library.module.css"
import { GrammarExampleList } from "./GrammarExampleList"
import { GrammarStructure } from "./GrammarStructure"
import grammar from "./grammar.module.css"

function UsageParagraphs({ text }: { text: string }) {
  const paragraphs = text
    .trim()
    .split(
      /\r?\n|(?<=[.!?])(?=[A-Z](?:[a-z]|\s)|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])|(?<=[。！？])(?=[A-Z](?:[a-z]|\s))/u,
    )
  return paragraphs.filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)
}

export function GrammarDetail() {
  const params = useParams<{ id: string }>()
  const search = useSearchParams()
  const id = positiveInteger(params.id)
  const query = useGrammarDetail(id)
  const missing = !id || (query.error instanceof ApiError && [400, 404].includes(query.error.status ?? 0))
  return (
    <div className={styles.library}>
      <Link className={styles.action} href={search.size ? `/grammar?${search}` : "/grammar"}>
        <ArrowLeft size={18} aria-hidden /> Back to grammar
      </Link>
      {missing ? (
        <LibraryState title="Grammar point not found">
          <p>Return to grammar to search for another pattern.</p>
        </LibraryState>
      ) : query.isError || query.isPaused ? (
        <LibraryState title="Couldn’t load this grammar point" retry={query.refetch} />
      ) : query.data ? (
        <Point key={query.data.id} point={query.data} refreshing={query.isFetching} retry={query.refetch} />
      ) : (
        <LibraryLoading label="Loading grammar point…" />
      )}
    </div>
  )
}

function Point({
  point,
  refreshing,
  retry,
}: {
  point: GrammarPointDetail
  refreshing: boolean
  retry: () => void
}) {
  const learn = useMarkGrammarAsLearned(point.id)
  useLessonTopic(point.level + " · " + point.key)
  const { details, structure } = point
  const hasNotes = details?.notes || details?.fun_fact || !!details?.caution?.length
  return (
    <article>
      <header className={grammar.hero}>
        <div className="min-w-0">
          <div className={styles.kicker}>JLPT {point.level} · Grammar</div>
          <h1 className={styles.term + " " + grammar.title} lang="ja">
            {point.key}
          </h1>
          {point.base_form && point.base_form !== point.key && (
            <p className="mt-2 text-xl text-muted-foreground" lang="ja">
              {point.base_form}
            </p>
          )}
        </div>
        <div className={grammar.save} aria-live="polite">
          {point.is_learned == null ? (
            <InlineError retry={retry}>Couldn’t check your progress.</InlineError>
          ) : point.is_learned ? (
            <>
              <div className={grammar.learned}>
                <CheckCircle2 size={20} aria-hidden />
                Saved as learned
              </div>
              <Link
                className="text-sm underline underline-offset-4 hover:text-primary"
                href="/grammar?status=learned"
              >
                View learned grammar
              </Link>
            </>
          ) : (
            <>
              <button
                type="button"
                className={styles.button}
                disabled={learn.isPending || refreshing}
                onClick={() => learn.mutate()}
              >
                {learn.isPending ? (
                  <Loader2 className="motion-safe:animate-spin" size={18} aria-hidden />
                ) : (
                  <CheckCircle2 size={19} aria-hidden />
                )}
                {learn.isPending ? "Saving…" : "Mark as learned"}
              </button>
              {learn.isError ? (
                <p role="alert" className="text-destructive">
                  Couldn’t confirm your progress. Try again.
                </p>
              ) : (
                <p>Find it later with the Learned filter.</p>
              )}
            </>
          )}
        </div>
      </header>

      {details?.meaning && (
        <section className={grammar.section}>
          <h2>Meaning</h2>
          <p className="max-w-prose text-xl leading-relaxed whitespace-pre-line">{details.meaning}</p>
        </section>
      )}
      {structure && (
        <section className={grammar.section}>
          <h2>Structure</h2>
          <GrammarStructure
            structure={structure}
            className="max-w-prose text-lg leading-relaxed text-primary"
          />
        </section>
      )}

      {!!point.examples?.length && (
        <GrammarExampleList examples={point.examples} readings={point.readings ?? []} />
      )}

      {!!point.relations?.length && (
        <section className={grammar.section}>
          <h2>Related grammar</h2>
          <ul className="max-w-prose space-y-4">
            {point.relations.map((relation) => (
              <li key={relation.id} className="wrap-anywhere">
                <p className="text-lg font-semibold" lang="ja">
                  {relation.pattern}
                </p>
                {relation.description && (
                  <p className="text-base text-muted-foreground sm:text-lg">{relation.description}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasNotes && (
        <section className={grammar.section}>
          <h2>Usage notes</h2>
          <div className="max-w-prose space-y-5 text-lg leading-relaxed">
            {details?.notes && <UsageParagraphs text={details.notes} />}
            {!!details?.caution?.length && (
              <div className="border-l-2 border-[var(--sun)] pl-4">
                <h3 className="font-semibold">Watch out for</h3>
                <ul className="list-disc space-y-2 pl-5">
                  {details.caution.map((note, index) => (
                    <li key={index} className="space-y-2">
                      <UsageParagraphs text={note} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {details?.fun_fact && (
              <div>
                <h3 className="font-semibold text-primary">Did you know?</h3>
                <div className="space-y-2">
                  <UsageParagraphs text={details.fun_fact} />
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </article>
  )
}
