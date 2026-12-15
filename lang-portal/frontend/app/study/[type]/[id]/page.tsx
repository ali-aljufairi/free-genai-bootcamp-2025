"use client"

import { use } from "react"
import dynamic from "next/dynamic"
import { notFound, redirect } from "next/navigation"
import { SessionLayout, useSessionProps } from "@/components/study/session-layout"

const Quiz = dynamic(() => import("@/components/study/quiz-study").then((module) => module.QuizStudy))
const Drawing = dynamic(() =>
  import("@/components/study/drawing-study").then((module) => module.DrawingStudy),
)
const Planner = dynamic(() => import("@/components/study/agent-study").then((module) => module.AgentStudy))
const Speech = dynamic(() => import("@/components/study/speech-study").then((module) => module.SpeechStudy))

const labels = {
  quiz: "Quiz",
  drawing: "Handwriting",
  agent: "Study planner",
  speech: "Speak and describe",
}

export default function StudySessionPage({ params }: { params: Promise<{ type: string; id: string }> }) {
  const { type, id } = use(params)
  const sessionProps = useSessionProps(id)
  if (type === "flashcards") redirect("/study/flashcards")
  if (type === "words" || type === "kanji") redirect(`/study/${type}`)
  if (!Object.hasOwn(labels, type)) notFound()
  const title = labels[type as keyof typeof labels]
  return (
    <SessionLayout title={title}>
      {type === "quiz" && <Quiz {...sessionProps} />}
      {type === "drawing" && <Drawing />}
      {type === "agent" && <Planner {...sessionProps} />}
      {type === "speech" && <Speech {...sessionProps} />}
    </SessionLayout>
  )
}
