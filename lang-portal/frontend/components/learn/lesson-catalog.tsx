"use client"

import { StudyLink } from "@/components/study-session/study-link"
import { ArrowRight } from "lucide-react"
import { lessons } from "@/lib/intro-lessons"
import { localCompletionLabel, useLastIntroduction } from "./completion"
import styles from "./learn.module.css"

export function LessonCatalog() {
  const lastCompleted = useLastIntroduction()
  return lessons.map((lesson) => (
    <StudyLink eager key={lesson.slug} href={"/learn/" + lesson.slug} className={styles.course}>
      <div>{lesson.level ? lesson.name + " sample" : lesson.name}</div>
      <div>
        <h2>{lesson.heading}</h2>
        <p>{lesson.summary}</p>
        {lastCompleted?.slug === lesson.slug && (
          <span className={styles.completionMarker}>{localCompletionLabel}</span>
        )}
      </div>
      <span lang="ja">{lesson.words[0][0]}</span>
      <ArrowRight aria-hidden />
    </StudyLink>
  ))
}
