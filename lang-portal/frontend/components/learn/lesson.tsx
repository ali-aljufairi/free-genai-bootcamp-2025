"use client"

import { HideEnglish, useTranslations } from "@/components/study/translation"
import { useLessonTopic } from "@/components/coach/lesson-context"
import { SoundToggle, useStudySound } from "@/components/study/sound-toggle"
import { useContext, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { LearnerMochi } from "@/components/coach/mochi-rewards"
import { useAuth } from "@clerk/nextjs"
import { ArrowRight, Check, RotateCcw, X } from "lucide-react"
import { type IntroLesson, freeLessonHistoryNotice } from "@/lib/intro-lessons"
import Listen from "./listen"
import { localCompletionLabel, recordLesson, useLastIntroduction } from "./completion"
import styles from "./learn.module.css"

function mochi(mood: "cheer" | "hello" | "think") {
  return <LearnerMochi pose={mood} width={255} height={226} alt="" />
}

export default function Lesson({ lesson }: { lesson: IntroLesson }) {
  const { isSignedIn, userId } = useAuth()
  const lastCompleted = useLastIntroduction()
  const play = useStudySound()
  const hideEnglish = useContext(HideEnglish)
  const { visible, show } = useTranslations()
  const { words, level, slug } = lesson
  const [step, setStep] = useState(-1)
  const [missed, setMissed] = useState<number[]>([])
  const [guesses, setGuesses] = useState<string[]>([])
  const content = useRef<HTMLDivElement>(null)
  const choices = useRef<HTMLDivElement>(null)
  const feedback = useRef<HTMLDivElement>(null)
  const current = words[step]
  useLessonTopic(current ? lesson.heading + " · " + current[0] : lesson.summary)
  useLayoutEffect(() => {
    const advance = feedback.current?.querySelector("button")
    if (guesses.length) {
      const target = advance ?? choices.current?.querySelector<HTMLButtonElement>("button:enabled")
      target?.focus({ preventScroll: true })
    }
    const reveal = advance ?? feedback.current?.firstElementChild
    reveal?.scrollIntoView({ block: "nearest" })
  }, [guesses])
  function move(to: number) {
    if (to === words.length) {
      play("complete")
      if (userId) recordLesson(slug, userId)
    }
    setStep(to)
    setGuesses([])
    if (to < 1) setMissed([])
    content.current?.focus({ preventScroll: true })
    content.current?.closest("main")?.scrollTo(0, 0)
  }
  const goal = "/onboarding?course=" + slug + "&completed=1"
  const destination = isSignedIn ? "/dashboard" : "/sign-up?redirect_url=" + encodeURIComponent(goal)

  function view() {
    if (step < 0)
      return (
        <>
          <div className={styles.lessonHead}>
            <div>
              <h1>{lesson.heading}</h1>
              <p>{lesson.summary}</p>
            </div>
            {mochi("hello")}
          </div>
          {hideEnglish && (
            <button
              className="text-link mb-2 min-h-11"
              type="button"
              aria-pressed={visible}
              onClick={() => show(!visible)}
            >
              {visible ? "Hide English" : "Show English"}
            </button>
          )}
          <ul className={styles.wordList}>
            {words.map(([term, sound, answer, example, meaning], i) => (
              <li key={term}>
                <b lang="ja">{term}</b>
                <Listen slug={slug} index={i} term={term} />
                <div>
                  {!!level && <span lang="ja">{sound}</span>}
                  {(!level || visible) && <strong>{answer}</strong>}
                </div>
                <div>
                  <span lang="ja">{example}</span>
                  {visible && <span>{meaning}</span>}
                </div>
              </li>
            ))}
          </ul>
          <div className={styles.bottom}>
            <button className="action" onClick={() => move(0)}>
              Test yourself <ArrowRight />
            </button>
          </div>
        </>
      )

    if (step === words.length)
      return (
        <div className={styles.finish}>
          {mochi("cheer")}
          <h1>Lesson complete!</h1>
          <p>
            {words.length - missed.length} of {words.length} right on your first try.
          </p>
          {!level && (
            <p className={styles.resultNote}>
              You’ve studied the five vowel sounds. You’ll meet more kana in the JLPT vocabulary samples.
            </p>
          )}
          <p className={styles.resultNote}>{freeLessonHistoryNotice}</p>
          {lastCompleted?.slug === slug && (
            <span className={styles.completionMarker}>{localCompletionLabel}</span>
          )}
          {missed.length > 0 && (
            <div className={styles.remember}>
              <h2>Practice again</h2>
              {missed.map((i) => (
                <div key={i}>
                  <span lang="ja">{words[i][0]}</span> {(!level || visible) && words[i][2]}
                  <Listen slug={slug} index={i} term={words[i][0]} />
                </div>
              ))}
            </div>
          )}
          <div className={styles.bottom}>
            <button className="text-link" onClick={() => move(-1)}>
              <RotateCcw size={17} />
              {level ? "Repeat lesson" : "Keep practicing vowels"}
            </button>
            <Link
              className="action"
              href={destination}
              onClick={() => {
                if (!isSignedIn) recordLesson(slug, null)
              }}
            >
              {isSignedIn ? "Go to dashboard" : "Set a daily goal"} <ArrowRight />
            </Link>
          </div>
          <div className={styles.followup}>
            {!level && (
              <Link className="text-link" href="/learn/jlpt-n5">
                Try the JLPT N5 sample
              </Link>
            )}
            <Link className="text-link" href="/learn">
              Browse JLPT samples
            </Link>
            <Link className="text-link" href="/study/courses">
              Explore study courses
            </Link>
          </div>
        </div>
      )

    const [term, sound, answer, example, meaning] = words[step]
    const correct = guesses.includes(answer)
    const retry = !correct && guesses.length > 0
    const options = [1, 3, 0].map(
      (_, i, offsets) => words[(step + offsets[(i + 2 * step) % 3]) % words.length][2],
    )
    function guess(choice: string) {
      if (correct || guesses.includes(choice)) return
      play(choice === answer ? "correct" : retry ? "retry" : "wrong")
      if (choice !== answer && !guesses.length) setMissed((previous) => [...previous, step])
      setGuesses((previous) => [...previous, choice])
    }
    return (
      <section className={styles.quiz}>
        <div className={styles.meter}>
          <progress value={step + Number(correct)} max={words.length} aria-label="Answers complete" />
          {step + 1} / {words.length}
          {!isSignedIn && <SoundToggle />}
        </div>
        <div className={styles.challenge}>
          {mochi(correct ? "cheer" : retry ? "think" : "hello")}
          <div>
            <h1>{level ? "What does this mean?" : "Which sound is this?"}</h1>
            <div className={styles.glyph}>
              <b lang="ja">{term}</b>
              <Listen key={term} slug={slug} index={step} term={term} />
            </div>
          </div>
        </div>
        <div className={styles.options} ref={choices} data-vowels={!level || undefined}>
          {options.map((choice) => {
            const tried = guesses.includes(choice)
            return (
              <button
                key={choice}
                disabled={correct || tried}
                onClick={() => guess(choice)}
                data-result={tried ? (choice === answer ? "right" : "wrong") : undefined}
              >
                {choice}
                {tried && (choice === answer ? <Check aria-label="Correct" /> : <X aria-label="Try again" />)}
              </button>
            )
          })}
        </div>
        <div className={styles.feedback} ref={feedback} role="status">
          {correct ? (
            <div>
              <strong>That’s right!</strong> <span lang="ja">{example}</span>
              {visible && " · " + meaning}
            </div>
          ) : retry ? (
            <div>
              Try again. <span lang="ja">{sound}</span> {level ? "means" : "sounds like"} <b>{answer}</b>.
            </div>
          ) : (
            <div>{level ? <span lang="ja">{sound}</span> : "Play the sound if you need a hint."}</div>
          )}
          {correct && (
            <button className="action" onClick={() => move(step + 1)}>
              {step + 1 === words.length ? "See results" : "Next"} <ArrowRight />
            </button>
          )}
        </div>
        <button className="text-link" onClick={() => move(-1)}>
          Review the list
        </button>
      </section>
    )
  }
  return (
    <div tabIndex={-1} ref={content} aria-live="polite">
      {view()}
    </div>
  )
}
