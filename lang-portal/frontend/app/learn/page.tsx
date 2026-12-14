import Image from "next/image"
import { StudyLink } from "@/components/study-session/study-link"
import { ArrowRight } from "lucide-react"
import { lessons } from "@/lib/intro-lessons"
import { pageMeta } from "@/lib/site"
import styles from "@/components/learn/learn.module.css"

export const metadata = pageMeta(
  "/learn",
  "Free Japanese lessons with audio",
  "Learn the first five hiragana or choose a vocabulary lesson for JLPT N5, N4, N3, N2 or N1. Listen to Japanese, read examples and test yourself.",
)

export default function LessonsPage() {
  return (
    <div className={"wrap " + styles.index}>
      <div className={styles.learnHead}>
        <div>
          <h1>Where will you start?</h1>
          <p>Five sounds or words per lesson. Listen first, then test yourself.</p>
        </div>
        <Image src="/mochi/hello.svg" width={186} height={165} alt="Mochi waves hello" priority />
      </div>
      {lessons.map((lesson) => (
        <StudyLink eager key={lesson.slug} href={"/learn/" + lesson.slug} className={styles.course}>
          <div>{lesson.name}</div>
          <div>
            <h2>{lesson.heading}</h2>
            <p>{lesson.summary}</p>
          </div>
          <span lang="ja">{lesson.words[0][0]}</span>
          <ArrowRight aria-hidden />
        </StudyLink>
      ))}
    </div>
  )
}
