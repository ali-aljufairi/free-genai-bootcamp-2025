"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { useGenerateQuiz } from "@/hooks/api/useQuiz"
import { useUserSettings } from "@/hooks/api/useUserSettings"
import { Question } from "./practice/question"
import { useStudySound } from "./sound-toggle"

export function QuizStudy({ onComplete }: { sessionId?: string; onComplete?: () => void }) {
  const settings = useUserSettings()
  const [chosenLevel, setLevel] = useState<number>()
  const level = chosenLevel ?? settings.data?.current_jlpt_level ?? 5
  const [count, setCount] = useState(3)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])
  const quiz = useGenerateQuiz()
  const play = useStudySound()
  const questions = quiz.data?.quiz?.questions ?? []
  const ready =
    questions.length > 0 &&
    questions.length === quiz.variables?.num_questions &&
    questions.every(
      (q) =>
        q.question &&
        q.choices?.length === 4 &&
        q.choices.filter((c) => c.is_correct).length === 1 &&
        new Set(q.choices.map((c) => c.text)).size === 4,
    )
  const current = ready && questions[index]

  if (current) {
    return (
      <Question
        key={index}
        index={index}
        total={questions.length}
        target={0}
        cards={false}
        prompt={{
          id: index,
          prompt: [current.question],
          correct: current.choices.findIndex((choice) => choice.is_correct),
          options: current.choices.map((choice) => choice.text),
          explanation: [current.grammar_point, current.explanation].filter(Boolean).join("\n"),
        }}
        answer={answers[index]}
        onPick={(choice) => setAnswers((prev) => (prev.length === index ? [...prev, choice] : prev))}
        onNext={() => {
          if (index + 1 === questions.length) play("complete")
          setIndex(index + 1)
        }}
        finishLabel="See score"
      />
    )
  }

  return (
    <div className="max-w-2xl border-y border-border py-6">
      {ready && (
        <div className="mb-6 border-b border-border pb-6" role="status">
          <h2 className="text-3xl font-bold">
            {questions.filter((q, i) => q.choices[answers[i]]?.is_correct).length} of {questions.length}{" "}
            correct
          </h2>
          <button
            type="button"
            onClick={onComplete}
            className="mt-3 min-h-11 font-medium text-primary hover:underline"
          >
            Return to dashboard
          </button>
        </div>
      )}
      <h2 className="text-2xl font-semibold tracking-tight">Generate a grammar quiz</h2>
      <div className="my-5 grid gap-4 sm:grid-cols-2">
        <label>
          JLPT level
          <select
            className="mt-2 block h-11 w-full border border-border bg-background px-3"
            value={level}
            onChange={(e) => setLevel(Number(e.target.value))}
          >
            {[5, 4, 3, 2, 1].map((n) => (
              <option value={n} key={n}>
                N{n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Questions
          <select
            className="mt-2 block h-11 w-full border border-border bg-background px-3"
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          >
            {[3, 5, 10, 15, 20].map((n) => (
              <option value={n} key={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {(quiz.isError || (quiz.isSuccess && !ready)) && (
        <p role="alert" className="mb-4">
          Quiz generation is unavailable.{" "}
          <Link href="/study/grammar" className="text-primary underline">
            Practice from the grammar library
          </Link>
        </p>
      )}
      <button
        type="button"
        className="inline-flex min-h-12 items-center gap-6 bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-60"
        disabled={quiz.isPending || (chosenLevel == null && settings.isPending)}
        onClick={() => {
          setIndex(0)
          setAnswers([])
          quiz.mutate({ level, num_questions: count })
        }}
      >
        {quiz.isPending ? "Generating…" : "Start quiz"}
        <ArrowRight className="size-5" />
      </button>
    </div>
  )
}
