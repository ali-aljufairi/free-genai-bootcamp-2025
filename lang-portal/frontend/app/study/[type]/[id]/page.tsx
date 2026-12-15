"use client"

import { use, useCallback } from "react"
import dynamic from "next/dynamic"
import { notFound, redirect, useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"

const Quiz = dynamic(() => import("@/components/study/quiz-study").then((module) => module.QuizStudy))
const Drawing = dynamic(() =>
  import("@/components/study/drawing-study").then((module) => module.DrawingStudy),
)
const Planner = dynamic(() => import("@/components/study/agent-study").then((module) => module.AgentStudy))
const Chat = dynamic(() => import("@/components/study/chat-study").then((module) => module.Chat))
const Speech = dynamic(() => import("@/components/study/speech-study").then((module) => module.SpeechStudy))

const labels = {
  quiz: "Quiz",
  drawing: "Handwriting",
  agent: "Study planner",
  chat: "Chat tutor",
  speech: "Speak and describe",
}

export default function StudySessionPage({ params }: { params: Promise<{ type: string; id: string }> }) {
  const { type, id } = use(params)
  const router = useRouter()
  const onComplete = useCallback(async () => {
    router.push("/dashboard")
  }, [router])
  if (type === "flashcards") redirect("/study/flashcards")
  if (type === "words" || type === "kanji") redirect(`/study/${type}`)
  if (!Object.hasOwn(labels, type)) notFound()
  const title = labels[type as keyof typeof labels]
  const sessionProps = { sessionId: id, onComplete }
  const workspace = type === "chat"
  return (
    <SubscriptionGate feature={title}>
      <div
        data-chat-workspace={workspace || undefined}
        className={workspace ? "flex h-full min-h-0 flex-col" : "mx-auto max-w-6xl"}
      >
        <div
          className={
            workspace
              ? "mb-3 flex min-h-11 shrink-0 items-center gap-4"
              : "mb-5 flex min-h-11 items-center gap-4"
          }
        >
          <Link
            href="/study"
            aria-label="Study activities"
            className="grid size-11 place-items-center text-primary hover:bg-muted"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <h1
            className={
              workspace
                ? "text-xl font-bold tracking-tight sm:text-2xl"
                : "text-2xl font-bold tracking-tight sm:text-3xl"
            }
          >
            {title}
          </h1>
        </div>
        {type === "quiz" && <Quiz {...sessionProps} />}
        {type === "drawing" && <Drawing />}
        {type === "agent" && <Planner {...sessionProps} />}
        {type === "chat" && <Chat {...sessionProps} />}
        {type === "speech" && <Speech {...sessionProps} />}
      </div>
    </SubscriptionGate>
  )
}
