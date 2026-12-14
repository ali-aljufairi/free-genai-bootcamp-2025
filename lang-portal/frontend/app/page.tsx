import Image from "next/image"
import { StudyLink } from "@/components/study-session/study-link"
import { ArrowRight, Headphones, PencilLine, Repeat2, Route } from "lucide-react"
import { headers } from "next/headers"
import { pageMeta, siteOrigin } from "@/lib/site"
import LevelPicker from "@/components/learn/level-picker"
import styles from "@/components/learn/learn.module.css"

const description =
  "Learn Japanese from your first hiragana to JLPT N1. Try short Japanese lessons with audio, then practice vocabulary, handwriting, grammar and conversation with Sorami."
export const metadata = pageMeta("/", "Learn Japanese from scratch or prepare for the JLPT", description)

const paths = [
  [
    "Listen and speak",
    "Try a conversation or describe a scene in Japanese. Hear what works and get feedback on your wording.",
    Headphones,
  ],
  [
    "Read and write",
    "Draw a character, see its stroke order and use what you learn in a reading passage.",
    PencilLine,
  ],
  [
    "Remember more",
    "Save vocabulary and grammar to groups. Come back when your words are due for review.",
    Repeat2,
  ],
  ["Plan a study session", "Choose a course or ask the tutor to help you turn a goal into a plan.", Route],
] as const

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") || undefined
  const data = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Sorami",
    url: siteOrigin,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    description,
    image: siteOrigin + "/sorami-social.png",
    inLanguage: "en",
    teaches: ["Hiragana", "Japanese vocabulary", "Kanji", "JLPT practice", "Japanese conversation"],
  }
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll("<", "\\u003c") }}
      />
      <section className={styles.hero} id="hero-section">
        <div className={"wrap " + styles.horizon}>
          <div className={styles.copy}>
            <h1>
              Japanese,
              <br />
              <em>step by step.</em>
            </h1>
            <p>Learn your first hiragana or study for the JLPT with Mochi, your Japanese study buddy.</p>
            <div className={styles.ctas}>
              <StudyLink eager href="/learn/hiragana" className="action sun">
                Start a free lesson <ArrowRight />
              </StudyLink>
              <StudyLink href="/?tour=welcome" className={styles.tourLink}>
                Take a tour
              </StudyLink>
            </div>
          </div>
          <div className={styles.illustration}>
            <svg viewBox="0 0 650 560" aria-hidden="true" className={styles.sketch} fill="none">
              <path
                stroke="var(--sky)"
                strokeWidth="3"
                strokeDasharray="9 10"
                strokeLinecap="round"
                d="M-22 326c80-60 161-67 131-127S24 216 74 194q28-12 21-72"
              />
              <g
                transform="translate(116 117) rotate(-20)"
                stroke="var(--ink)"
                strokeWidth="5"
                strokeLinejoin="round"
              >
                <path d="M-80-19 63-49-29 26l-4-25Z" fill="var(--paper)" />
                <path d="M-33 1 63-49-13 6-29 26Z" fill="var(--sky)" />
                <path d="M-18 5 63-49 15 36Z" fill="var(--paper)" />
              </g>
              <path
                d="M101 66 89 45m33 11-3-23m28 16 8-19m407 57 10-26m7 40 26-12m-21 37 21 2"
                stroke="var(--sun)"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <path
                d="M93 378q4 36 32 38-27 6-32 40-4-33-32-40 28-4 32-38M594 314q5 38 31 40-26 2-31 40-4-38-30-40 26-3 30-40"
                fill="var(--sun)"
              />
              <path
                d="M545 420q3 20 17 22-13 3-17 24-3-20-16-24 14-3 16-22M216 54q2 16 16 18-13 3-16 20-2-16-14-20 13-3 14-18"
                fill="var(--paper)"
              />
              <path
                d="M184 494q76 11 152-6m-98 26 72-5"
                stroke="var(--ice)"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
            <Image
              priority
              src="/mochi/hello.svg"
              width={640}
              height={569}
              alt="Mochi, a cloud kitten wearing a golden star bell, waves hello."
            />
          </div>
        </div>
      </section>
      <LevelPicker />
      <section className={styles.methods} id="practice">
        <div className="wrap">
          <h2>Go beyond flashcards.</h2>
          <div>
            {paths.map(([title, text, Icon]) => (
              <div key={title}>
                <Icon aria-hidden size={31} strokeWidth={1.8} />
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
          <StudyLink href="/study" className="text-link">
            Explore all ten study activities <ArrowRight size={19} />
          </StudyLink>
        </div>
      </section>
      <section className={"wrap " + styles.signup}>
        <div>
          <h2>Make Japanese a daily habit.</h2>
          <p>Choose your goal, track progress and pick up where you left off.</p>
        </div>
        <StudyLink href="/sign-up" className="action">
          Create an account <ArrowRight />
        </StudyLink>
      </section>
    </>
  )
}
