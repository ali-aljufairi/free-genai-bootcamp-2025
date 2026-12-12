import type { CSSProperties } from "react"
import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Seal } from "@/components/brand/seal"
import { LandingGetStarted } from "@/components/landing/landing-get-started"
import { NightSky } from "@/components/landing/night-sky"
import { TryCard } from "@/components/landing/try-card"
import { WordMarquee } from "@/components/landing/word-marquee"
import TourGuide from "@/components/common/tour-guide"

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Sorami",
  alternateName: "空見",
  description: "AI-powered Japanese language learning platform with immersive tools for lasting fluency",
  url: process.env.NEXT_PUBLIC_APP_URL || "https://sorami.app",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  featureList: [
    "AI Live Speaking Practice",
    "AI Chat Tutor",
    "Speech-to-Image Learning",
    "Interactive Flashcards",
    "JLPT-Aligned Content",
    "Progress Tracking",
  ],
}

const delay = (ms: number) => ({ ["--d" as string]: `${ms}ms` }) as CSSProperties

// The night sky behind the hero and the closing call to action: deep indigo fading to a vermilion dawn
const SKY_GRADIENT =
  "linear-gradient(to bottom, oklch(11% 0.03 275) 0%, oklch(15% 0.045 278) 45%, oklch(22% 0.07 300) 72%, oklch(38% 0.13 28) 92%, oklch(52% 0.16 40) 100%)"

export default function HomePage() {
  return (
    <div style={{ ["--page-bg" as string]: "var(--background)" } as CSSProperties}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      {/* ── Hero: the night sky ─────────────────────────────────────────── */}
      <section
        id="hero-section"
        className="dark grain relative flex min-h-[calc(100svh-var(--header-height))] flex-col overflow-hidden text-foreground"
        style={{ background: SKY_GRADIENT }}
      >
        <NightSky className="absolute inset-0 h-full w-full" />

        {/* Moon */}
        <div
          aria-hidden="true"
          className="moon-drift pointer-events-none absolute right-[5%] top-[4%] h-20 w-20 md:right-[5%] md:top-[7%] md:h-36 md:w-36"
        >
          <div
            className="rise h-full w-full rounded-full"
            style={{
              ...delay(200),
              background:
                "radial-gradient(circle at 34% 32%, oklch(97% 0.03 90) 0%, oklch(90% 0.07 85) 45%, oklch(78% 0.09 75) 100%)",
              boxShadow:
                "0 0 60px 10px oklch(88% 0.08 85 / 0.25), 0 0 180px 60px oklch(88% 0.08 85 / 0.1), inset -18px -14px 40px oklch(60% 0.08 60 / 0.35)",
            }}
          >
            <span className="absolute left-[56%] top-[28%] h-[16%] w-[16%] rounded-full bg-[oklch(80%_0.06_75/0.5)]" />
            <span className="absolute left-[30%] top-[58%] h-[11%] w-[11%] rounded-full bg-[oklch(80%_0.06_75/0.45)]" />
            <span className="absolute left-[62%] top-[64%] h-[7%] w-[7%] rounded-full bg-[oklch(80%_0.06_75/0.4)]" />
          </div>
        </div>

        <div className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-12 px-6 pb-48 pt-16 md:grid-cols-12 md:px-10 md:pb-56 md:pt-20">
          <div className="md:col-span-8">
            <p className="eyebrow rise flex items-center gap-3 text-moon" style={delay(100)}>
              <span className="h-px w-10 bg-moon/60" />
              空見 · Sorami<span className="hidden sm:inline"> · Japanese for sky-watchers</span>
            </p>

            <h1
              className="mt-8 font-display text-[clamp(3.2rem,9vw,7.5rem)] font-extrabold leading-[0.92] tracking-[-0.03em]"
            >
              <span className="rise block" style={delay(250)}>
                Look up.
              </span>
              <span className="rise -mt-[0.18em] block text-foreground/90" style={delay(420)}>
                Learn to{" "}
                <ruby className="text-primary [ruby-align:center]">
                  see
                  <rt lang="ja" className="pb-2 text-[0.2em] font-medium leading-none tracking-normal text-moon">
                    みる
                  </rt>
                </ruby>
              </span>
              <span className="rise block text-foreground/90" style={delay(560)}>
                Japanese.
              </span>
            </h1>

            <p
              className="rise mt-8 max-w-xl text-lg leading-relaxed text-foreground/70 md:text-xl"
              style={delay(720)}
            >
              Flashcards that remember for you, an AI partner who answers when you speak, and spaced
              review that brings each word back the night before you forget it.
            </p>

            <div className="rise mt-10 flex flex-col gap-3 sm:flex-row sm:items-center" style={delay(880)}>
              <LandingGetStarted
                label="Begin for free"
                withArrow
                className="h-12 px-7 text-base shadow-[0_10px_40px_-10px_var(--primary)]"
              />
              <TourGuide />
            </div>

            <dl
              className="rise mt-14 grid max-w-xl grid-cols-3 border-t border-foreground/15 pt-6"
              style={delay(1040)}
            >
              {[
                ["N5 → N1", "JLPT path"],
                ["24 / 7", "AI tutor"],
                ["SRS", "Spaced review"],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="eyebrow text-[0.62rem] text-foreground/50">{label}</dt>
                  <dd className="mt-1 font-display text-2xl font-bold md:text-3xl">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Vertical poem with the seal pressed under it */}
          <div className="hidden justify-end md:col-span-4 md:flex">
            <div className="flex items-start gap-6">
              <p
                lang="ja"
                className="tategaki rise font-display text-4xl font-medium leading-[1.9] tracking-[0.25em] text-foreground/80 lg:text-5xl"
                style={delay(600)}
              >
                空を見上げて
                <br />
                言葉を学ぶ
              </p>
              <Seal glyph="空見" animate delayMs={1300} className="mt-auto h-16 w-16 text-lg tracking-tighter" />
            </div>
          </div>
        </div>

        {/* Ink-wash mountain ridges; the nearest one melts into the page below */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-[38%] w-full"
          viewBox="0 0 1440 400"
          preserveAspectRatio="none"
        >
          <path
            d="M0 210 L120 150 L210 185 L330 95 L420 160 L540 120 L640 175 L760 70 L860 150 L980 110 L1090 170 L1200 105 L1310 160 L1440 120 L1440 400 L0 400 Z"
            fill="oklch(24% 0.06 290 / 0.75)"
          />
          <path
            d="M0 270 L140 215 L260 250 L380 190 L520 245 L640 205 L780 260 L900 200 L1040 250 L1180 210 L1300 255 L1440 220 L1440 400 L0 400 Z"
            fill="oklch(17% 0.045 280 / 0.92)"
          />
          <path
            d="M0 330 L180 300 L360 325 L560 290 L760 330 L960 300 L1160 330 L1320 305 L1440 320 L1440 400 L0 400 Z"
            fill="var(--page-bg)"
          />
        </svg>

        <a
          href="#ai-features-section"
          className="eyebrow absolute bottom-[34%] right-6 z-10 hidden flex-col items-center gap-3 text-[0.6rem] text-foreground/50 transition-colors hover:text-foreground md:right-10 md:flex"
        >
          <span className="tategaki tracking-[0.3em]">Scroll</span>
          <span className="relative block h-12 w-px overflow-hidden bg-foreground/15">
            <span className="scroll-cue absolute inset-0 bg-primary" />
          </span>
        </a>
      </section>

      <WordMarquee />

      {/* ── Features ───────────────────────────────────────────────────── */}
      <section id="ai-features-section" className="mx-auto max-w-7xl px-6 py-24 md:px-10 md:py-36">
        <div className="reveal grid gap-6 md:grid-cols-12">
          <p className="eyebrow text-primary md:col-span-3">壱 — The teachers</p>
          <h2 className="font-display text-4xl font-bold leading-[1.05] md:col-span-9 md:text-6xl">
            Four AI tutors.
            <br />
            <span className="text-muted-foreground">One night sky to learn under.</span>
          </h2>
        </div>

        <ol className="mt-16 border-b border-border md:mt-24">
          {aiFeatures.map((feature, i) => (
            <li
              key={feature.title}
              className="reveal group grid gap-6 border-t border-border py-10 transition-colors duration-500 hover:bg-card md:grid-cols-12 md:gap-8 md:px-6 md:py-14"
            >
              <span
                aria-hidden="true"
                className="font-display text-7xl font-extrabold leading-none tracking-tight text-transparent transition-colors duration-500 [-webkit-text-stroke:1.5px_var(--primary)] group-hover:text-primary md:col-span-2 md:text-8xl"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="md:col-span-5">
                <p className="eyebrow text-muted-foreground">{feature.tag}</p>
                <h3 className="mt-3 font-display text-3xl font-bold md:text-4xl">{feature.title}</h3>
              </div>
              <div className="md:col-span-5">
                <p className="text-lg leading-relaxed text-muted-foreground">{feature.description}</p>
                <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                  {feature.benefits.map((benefit) => (
                    <li key={benefit} className="flex items-start gap-2">
                      <span aria-hidden="true" className="mt-[0.55em] h-px w-3 shrink-0 bg-primary" />
                      {benefit}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Try a card ─────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-y border-border bg-card">
        <span
          lang="ja"
          aria-hidden="true"
          className="pointer-events-none absolute -left-10 -top-24 select-none font-display text-[28rem] font-extrabold leading-none text-foreground/[0.035] md:text-[40rem]"
        >
          学
        </span>
        <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-6 py-24 md:grid-cols-2 md:px-10 md:py-32">
          <div className="reveal">
            <p className="eyebrow text-primary">弐 — Try it now</p>
            <h2 className="mt-6 font-display text-4xl font-bold leading-[1.05] md:text-5xl">
              Meet your first word
              <br />
              before you sign up.
            </h2>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground">
              Every card shows the kanji, its reading and a real sentence with furigana. Sorami then
              schedules it to return just as it starts to fade.
            </p>
            <ol className="mt-10 space-y-5">
              {[
                ["見る", "See the kanji and guess"],
                ["読む", "Read it in context, with furigana"],
                ["覚える", "Review it tomorrow, then next week"],
              ].map(([ja, en], i) => (
                <li key={en} className="flex items-baseline gap-5 border-t border-border pt-5">
                  <span className="eyebrow w-6 text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                  <span lang="ja" className="w-20 font-display text-2xl font-bold">
                    {ja}
                  </span>
                  <span className="text-muted-foreground">{en}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="reveal flex justify-center md:justify-end">
            <TryCard />
          </div>
        </div>
      </section>

      {/* ── Why Sorami ─────────────────────────────────────────────────── */}
      <section id="why-choose-section" className="mx-auto max-w-7xl px-6 py-24 md:px-10 md:py-36">
        <div className="reveal grid gap-6 md:grid-cols-12">
          <p className="eyebrow text-primary md:col-span-3">参 — Why Sorami</p>
          <h2 className="font-display text-4xl font-bold leading-[1.05] md:col-span-9 md:text-6xl">
            Everything a learner needs.
            <br />
            <span className="text-muted-foreground">Nothing that gets in the way.</span>
          </h2>
        </div>

        <div className="mt-16 grid gap-px border border-border bg-border md:mt-24 md:grid-cols-2 lg:grid-cols-3">
          {valuePropositions.map((prop) => (
            <article
              key={prop.title}
              className="reveal group relative bg-background p-8 transition-colors duration-500 hover:bg-card md:p-10"
            >
              <div className="flex items-baseline justify-between">
                <span
                  lang="ja"
                  aria-hidden="true"
                  className="font-display text-6xl font-extrabold leading-none transition-colors duration-500 group-hover:text-primary"
                >
                  {prop.glyph}
                </span>
                <span lang="ja" className="eyebrow text-muted-foreground">
                  {prop.reading}
                </span>
              </div>
              <h3 className="mt-10 font-display text-2xl font-bold">{prop.title}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">{prop.description}</p>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-primary transition-transform duration-500 group-hover:scale-x-100"
              />
            </article>
          ))}
        </div>
      </section>

      {/* ── Closing call to action: dawn ───────────────────────────────── */}
      <section
        id="cta-section"
        className="dark grain relative overflow-hidden text-foreground"
        style={{ background: SKY_GRADIENT }}
      >
        <NightSky className="absolute inset-0 h-full w-full" />
        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-6 py-32 text-center md:py-44">
          <Seal glyph="始" className="h-20 w-20 text-4xl" />
          <p className="eyebrow mt-10 text-moon">Beta · open now</p>
          <h2 className="mt-6 font-display text-5xl font-extrabold leading-[1] tracking-[-0.02em] md:text-7xl">
            Tonight, learn
            <br />
            your first word.
          </h2>
          <p className="mt-6 max-w-lg text-lg text-foreground/70">
            Ten minutes under the stars is enough to start. Sorami remembers the rest.
          </p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <LandingGetStarted
              label="Begin for free"
              withArrow
              className="h-12 px-7 text-base shadow-[0_10px_40px_-10px_var(--primary)]"
            />
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-12 border-foreground/25 px-7 text-base hover:border-foreground hover:bg-transparent"
            >
              <Link href="/pricing">
                See pricing
                <ArrowUpRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}

const aiFeatures = [
  {
    tag: "Speak",
    title: "AI Live Speaking",
    description:
      "Hold a real conversation in Japanese. Your speaking partner listens, answers in kind and corrects your pronunciation as you go.",
    benefits: ["Real-time conversation", "Pronunciation feedback", "Natural dialogue", "Speaking confidence"],
  },
  {
    tag: "Ask",
    title: "AI Chat Tutor",
    description:
      "Ask why a particle changes, or for ten more examples. Grammar and vocabulary explained for your level, at any hour.",
    benefits: ["Grammar explained", "Words in context", "Adapts to your level", "Always available"],
  },
  {
    tag: "Imagine",
    title: "Speech to Image",
    description:
      "Describe a scene in Japanese and watch it appear. Words stick when you can see them.",
    benefits: ["Visual memory", "Creative practice", "Vocabulary in context", "Learning that feels like play"],
  },
  {
    tag: "Live it",
    title: "AI Agent Study",
    description:
      "Order at a ramen counter, ask for directions in Kyoto. Practise the situations you will actually meet.",
    benefits: ["Real-world scenarios", "Guided feedback", "Context first", "Dynamic sessions"],
  },
]

const valuePropositions = [
  {
    glyph: "書",
    reading: "しょ · library",
    title: "A deep library",
    description: "Vocabulary, kanji and JLPT-aligned questions from N5 to N1, all in one place.",
  },
  {
    glyph: "道",
    reading: "みち · paths",
    title: "Many ways in",
    description: "Flashcards, quizzes, chat, speaking, drawing and AI scenarios. Learn the way you learn best.",
  },
  {
    glyph: "図",
    reading: "ず · insight",
    title: "A clear dashboard",
    description: "See what you know, what is due and what to study next, at a glance.",
  },
  {
    glyph: "歩",
    reading: "ほ · progress",
    title: "Progress you can feel",
    description: "Streaks, mastery and review history that keep you coming back night after night.",
  },
  {
    glyph: "己",
    reading: "おのれ · you",
    title: "Made for you",
    description: "Sorami adapts to your strengths, your gaps and your pace.",
  },
  {
    glyph: "静",
    reading: "しず · calm",
    title: "Calm by design",
    description: "No noise, no clutter. Just you, the words and a quiet place to learn them.",
  },
]
