import { HideEnglish, Translation } from "@/components/study/translation"
import { useLessonTopic } from "@/components/coach/lesson-context"
import { useStudySound } from "@/components/study/sound-toggle"
import { useCallback, useContext, useEffect, useRef, useState } from "react"
import { LearnerMochi, EarnedPoints } from "@/components/coach/mochi-rewards"
import { RefreshCw, Settings, X } from "lucide-react"
import { useWordBuilderStore } from "@/stores/word-builder-store"
import { useRefreshKanji, useSubmitWordBuilder } from "@/hooks/api/use-word-builder"
import type { Kanji, WordBuilderSession, WordBuilderValidWord } from "@/types/api"

type Props = { session: WordBuilderSession; onComplete: () => void }

const empty = (): (Kanji | null)[] => [null, null, null, null]
const characters = (slots: (Kanji | null)[]) => slots.map((k) => k?.character).join("")
const clock = (seconds: number) => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
const action =
  "inline-flex min-h-11 items-center gap-2 font-medium text-primary enabled:hover:underline disabled:opacity-50"

export function WordBuilderGame({ session, onComplete }: Props) {
  const { preferences } = useWordBuilderStore()
  const play = useStudySound()
  const hideEnglish = useContext(HideEnglish)
  const refresh = useRefreshKanji()
  const { mutate: submit, data: score, isPending, isError, variables } = useSubmitWordBuilder()
  const [board, setBoard] = useState({ kanji: session.kanji, valid_words: session.valid_words })
  useLessonTopic(
    variables ? undefined : "Available kanji: " + board.kanji.map((tile) => tile.character).join("、"),
  )
  const [used, setUsed] = useState(() => new Set(board.kanji.map((k) => k.id)))
  const [refreshes, setRefreshes] = useState(0)
  const [slots, setSlots] = useState(empty)
  const [found, setFound] = useState<WordBuilderValidWord[]>([])
  const [attempts, setAttempts] = useState(0)
  const [feedback, setFeedback] = useState("")
  const [remaining, setRemaining] = useState(session.time_limit)
  const [deadline] = useState(() => Date.now() + session.time_limit * 1000)
  const ended = useRef(false)
  const dragged = useRef<{ tile: Kanji; from?: number } | null>(null)

  const finish = useCallback(() => {
    if (ended.current) return
    ended.current = true
    const elapsed = session.time_limit - Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
    submit(
      {
        session_id: session.session_id,
        formed_words: found.map((word) => word.kanji),
        total_attempts: attempts,
        refresh_count: refreshes,
        time_spent: elapsed,
      },
      { onSuccess: () => play("complete"), onError: () => play("error") },
    )
  }, [session, submit, attempts, deadline, found, refreshes, play])

  useEffect(() => {
    if (variables) return
    const tick = () => {
      const time = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setRemaining(time)
      if (time === 0) finish()
    }
    tick()
    const interval = window.setInterval(tick, 250)
    return () => window.clearInterval(interval)
  }, [deadline, finish, variables])

  function check(next: typeof slots, automatic = false) {
    const text = characters(next)
    if (ended.current || next.filter(Boolean).length < 2) return
    const match = board.valid_words.find((word) => word.kanji === text)
    if (automatic && !match && next.includes(null)) return
    if (found.some((word) => word.kanji === text)) {
      if (!automatic) play("retry")
      setFeedback("You already found " + text + ". Try a different word.")
      return
    }
    setAttempts((n) => n + 1)
    play(match ? "correct" : "wrong")
    if (match) {
      setFound((previous) => [match, ...previous])
      setFeedback([match.kanji, match.kana, !hideEnglish && match.english].filter(Boolean).join(" · "))
      if (preferences.auto_clear_on_success) setSlots(empty())
    } else {
      setFeedback(text + " isn’t in this set. Try another combination.")
    }
  }

  function place(tile: Kanji, to: number, from?: number) {
    if (to < 0 || from === to || ended.current) return
    const next = [...slots]
    if (from !== undefined) next[from] = slots[to]
    next[to] = tile
    setSlots(next)
    setFeedback("")
    if (preferences.auto_validate) check(next, true)
  }

  function changeBoard() {
    refresh.mutate(
      { session_id: session.session_id, used_kanji_ids: [...used], jlpt_level: preferences.jlpt_level },
      {
        onSuccess: (next) => {
          if (ended.current) return
          setBoard(next)
          setSlots(empty())
          setUsed(new Set([...used, ...next.kanji.map((tile) => tile.id)]))
          setRefreshes((n) => n + 1)
          setFeedback("New kanji ready.")
        },
      },
    )
  }

  if (variables) {
    return (
      <section className="space-y-6">
        <div className="flex items-center justify-between gap-4 bg-[var(--ice)] px-5 py-6 text-[var(--ink)] sm:px-10">
          <div>
            <p role="status">{score ? "Game saved" : isPending ? "Saving game…" : "Game over"}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-5xl">
              {found.length} {found.length === 1 ? "word" : "words"} in {clock(variables.time_spent)}
            </h2>
            <p className="mt-2">
              {attempts} {attempts === 1 ? "attempt" : "attempts"}
              {score && attempts > 0 ? " · " + Math.round(score.accuracy) + "% accuracy" : ""}
            </p>
            {score && <EarnedPoints points={score.words_formed} />}
          </div>
          <LearnerMochi pose="cheer" alt="" width={150} height={130} className="w-1/3 max-w-36" />
        </div>
        {isError && (
          <p role="alert">
            We couldn’t confirm the save.{" "}
            <button
              className={action}
              onClick={() =>
                submit(variables, { onSuccess: () => play("complete"), onError: () => play("error") })
              }
            >
              Retry save
            </button>
          </p>
        )}
        {!isPending && (
          <button className={action} onClick={onComplete}>
            {score ? "Play again" : "Discard game"}
          </button>
        )}
        <WordList words={found} />
      </section>
    )
  }

  return (
    <section>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border py-3 text-sm sm:gap-x-6 sm:text-base">
        <strong className="text-2xl tabular-nums text-primary" role="timer">
          {clock(remaining)}
        </strong>
        <div className="flex flex-1 flex-wrap gap-x-3 whitespace-nowrap sm:gap-x-6">
          <span>{found.length} found</span>
          <span>{attempts} attempts</span>
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-6">
          <button className={action} onClick={finish}>
            Finish game
          </button>
          <button
            className={action + " min-w-11 justify-center sm:min-w-0"}
            onClick={() => {
              if (window.confirm("Discard this game and return to settings?")) onComplete()
            }}
            aria-label="Game settings"
          >
            <Settings className="size-5" />
          </button>
        </div>
      </div>
      <div className="bg-[var(--blue)] p-4 text-[var(--paper)] sm:px-8 sm:py-6">
        <h2 className="mb-4 text-lg font-semibold">Tap or drag two to four kanji to form a word.</h2>
        <div className="grid grid-cols-4 gap-2 sm:gap-4">
          {slots.map((tile, i) => (
            <button
              key={i}
              className="relative flex min-h-20 items-center justify-center border border-dashed border-[var(--paper)] font-serif text-3xl sm:min-h-32 sm:text-5xl"
              lang="ja"
              aria-label={tile ? "Remove " + tile.character : "Empty slot " + (i + 1)}
              draggable={!!tile}
              onDragStart={() => {
                if (tile) dragged.current = { tile, from: i }
              }}
              onDragOver={(e) => e.preventDefault()}
              onDragEnd={() => {
                dragged.current = null
              }}
              onDrop={(e) => {
                e.preventDefault()
                const item = dragged.current
                if (item) place(item.tile, i, item.from)
                dragged.current = null
              }}
              onClick={() => {
                setSlots(slots.map((item, j) => (i === j ? null : item)))
                setFeedback("")
              }}
            >
              {tile?.character}
              {tile && <X className="absolute top-1 right-1 size-4" />}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <button
            className="min-h-11 bg-[var(--sun)] px-4 font-semibold text-[var(--ink)] disabled:opacity-60"
            disabled={slots.filter(Boolean).length < 2}
            onClick={() => check(slots)}
          >
            Check word
          </button>
          <button
            className="min-h-11 font-medium hover:underline"
            onClick={() => {
              setSlots(empty())
              setFeedback("")
            }}
          >
            Clear
          </button>
          <p role="status" className="min-w-0 flex-auto font-medium wrap-anywhere">
            {feedback}
          </p>
        </div>
      </div>
      <div className="my-3 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Kanji</h2>
        <button disabled={refresh.isPending} className={action} onClick={changeBoard}>
          <RefreshCw className="size-4" />
          {refresh.isPending ? "Refreshing…" : "New kanji"}
        </button>
      </div>
      {refresh.isError && (
        <p role="alert" className="mb-3 text-destructive">
          Couldn’t load more kanji. You can keep playing this set.
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 md:grid-cols-6">
        {board.kanji.map((tile) => (
          <button
            key={tile.id}
            draggable
            onDragStart={() => {
              dragged.current = { tile }
            }}
            onDragEnd={() => {
              dragged.current = null
            }}
            className="min-h-20 min-w-0 cursor-grab border border-border px-2 py-3 hover:border-primary hover:text-primary active:cursor-grabbing"
            onClick={() => place(tile, slots.indexOf(null))}
          >
            <span className="font-serif text-3xl font-bold" lang="ja">
              {tile.character}
            </span>
            {preferences.show_hints && (
              <span className="mt-1 block text-xs wrap-anywhere text-muted-foreground">
                {!hideEnglish && tile.meanings?.[0]}
                <span lang="ja" className="block">
                  {tile.onyomi || tile.kunyomi}
                </span>
              </span>
            )}
          </button>
        ))}
      </div>
      <WordList words={found} />
    </section>
  )
}

function WordList({ words }: { words: WordBuilderValidWord[] }) {
  if (!words.length) return null
  return (
    <div className="mt-7">
      <h2 className="mb-3 text-xl font-semibold">Words you found</h2>
      {words.map((word) => (
        <p key={word.kanji} className="flex flex-wrap items-center gap-4 border-t border-border py-3">
          <strong className="text-xl" lang="ja">
            {word.kanji}
          </strong>
          <span lang="ja">{word.kana}</span>
          <Translation>{word.english}</Translation>
        </p>
      ))}
    </div>
  )
}
