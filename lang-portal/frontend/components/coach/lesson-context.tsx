"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import type { CoachPage } from "@/lib/coach"

type Lesson = { text?: string; page?: CoachPage }
const LessonContext = createContext<Lesson | undefined>(undefined)
const PublishLesson = createContext<React.Dispatch<React.SetStateAction<Lesson | undefined>> | undefined>(
  undefined,
)

export function CoachLessonProvider({ children }: { children: ReactNode }) {
  const [lesson, publish] = useState<Lesson>()
  return (
    <PublishLesson.Provider value={publish}>
      <LessonContext.Provider value={lesson}>{children}</LessonContext.Provider>
    </PublishLesson.Provider>
  )
}

export function useCoachLesson() {
  return useContext(LessonContext)
}

export function useLessonTopic(topic: string | undefined, page?: CoachPage) {
  const publish = useContext(PublishLesson)
  useEffect(() => {
    if (!publish || (!topic?.trim() && !page)) return
    const lesson = { page, text: topic && Array.from(topic.trim()).slice(0, 500).join("") }
    publish(lesson)
    return () => publish((current) => (current === lesson ? undefined : current))
  }, [publish, topic, page])
}
