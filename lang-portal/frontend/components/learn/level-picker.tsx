"use client"
import { useState } from "react"
import { StudyLink } from "@/components/study-session/study-link"
import { ArrowRight } from "lucide-react"
import { lessons } from "@/lib/intro-lessons"
import Listen from "./listen"
import styles from "./learn.module.css"

export default function LevelPicker() {
  const [selected, setSelected] = useState(0)
  const lesson = lessons[selected]
  const [written, sound, meaning] = lesson.words[0]
  return (
    <section id="lessons" className={"wrap " + styles.picker}>
      <div className={styles.pickerTop}>
        <h2>Choose your level</h2>
        <div role="group" aria-label="Japanese level" className={styles.levels}>
          {lessons.map((c, i) => (
            <button
              key={c.slug}
              aria-pressed={selected === i}
              aria-label={c.name}
              onClick={() => setSelected(i)}
            >
              {i > 1 ? "N" + c.level : c.name}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite" className={styles.preview}>
        <div className={styles.sample}>
          <span className={styles.sampleLetter} lang="ja">
            {written}
          </span>
          <div>
            <span lang="ja">{sound}</span>
            <strong>{meaning}</strong>
          </div>
          <Listen key={lesson.slug} slug={lesson.slug} index={0} term={written} />
        </div>
        <div>
          <h3>{lesson.heading}</h3>
          <p>{lesson.summary}</p>
        </div>
        <StudyLink eager href={"/learn/" + lesson.slug} className="action">
          Try {lesson.level ? lesson.name : "hiragana"}
          <ArrowRight />
        </StudyLink>
      </div>
    </section>
  )
}
