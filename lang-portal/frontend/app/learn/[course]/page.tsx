import { notFound } from "next/navigation"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { getLesson } from "@/lib/intro-lessons"
import { pageMeta } from "@/lib/site"
import Lesson from "@/components/learn/lesson"
import styles from "@/components/learn/learn.module.css"

type Props = { params: Promise<{ course: string }> }

export async function generateMetadata({ params }: Props) {
  const lesson = getLesson((await params).course)
  if (!lesson) notFound()
  const title = lesson.level
    ? lesson.name + " vocabulary · " + lesson.heading
    : "Learn hiragana · The five Japanese vowels"
  return pageMeta("/learn/" + lesson.slug, title, lesson.summary)
}

export default async function LessonPage({ params }: Props) {
  const lesson = getLesson((await params).course)
  if (!lesson) notFound()
  return (
    <article className={"wrap " + styles.intro}>
      <div className={styles.topLine}>
        <Link href="/learn">
          <ArrowLeft size={19} />
          All lessons
        </Link>
        <span>{lesson.level ? lesson.name + " sample" : lesson.name}</span>
      </div>
      <Lesson key={lesson.slug} lesson={lesson} />
    </article>
  )
}
