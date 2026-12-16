import Image from "next/image"
import { LessonCatalog } from "@/components/learn/lesson-catalog"
import { freeLessonHistoryNotice } from "@/lib/intro-lessons"
import { pageMeta } from "@/lib/site"
import styles from "@/components/learn/learn.module.css"

export const metadata = pageMeta(
  "/learn",
  "Free Japanese lessons with audio",
  "Learn the first five hiragana or choose a vocabulary sample for JLPT N5, N4, N3, N2 or N1. Listen to Japanese, read examples and test yourself.",
)

export default function LessonsPage() {
  return (
    <div className={"wrap " + styles.index}>
      <div className={styles.learnHead}>
        <div>
          <h1>Where will you start?</h1>
          <p>
            Start with five hiragana or pick any JLPT vocabulary sample. Listen first, then test yourself.
          </p>
          <p>{freeLessonHistoryNotice}</p>
        </div>
        <Image src="/mochi/hello.svg" width={186} height={165} alt="Mochi waves hello" priority />
      </div>
      <LessonCatalog />
    </div>
  )
}
