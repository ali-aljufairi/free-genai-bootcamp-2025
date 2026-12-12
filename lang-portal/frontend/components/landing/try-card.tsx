"use client"

import { useState } from "react"
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react"
import { cn } from "@/lib/utils"

const CARDS = [
  {
    kanji: "星",
    kana: "ほし",
    romaji: "hoshi",
    meaning: "star",
    level: "N4",
    sentence: [
      { t: "夜空", r: "よぞら" },
      { t: "に" },
      { t: "星", r: "ほし", hl: true },
      { t: "が" },
      { t: "光", r: "ひか" },
      { t: "る。" },
    ],
    translation: "Stars shine in the night sky.",
  },
  {
    kanji: "空",
    kana: "そら",
    romaji: "sora",
    meaning: "sky",
    level: "N4",
    sentence: [
      { t: "今日", r: "きょう" },
      { t: "の" },
      { t: "空", r: "そら", hl: true },
      { t: "は" },
      { t: "青", r: "あお" },
      { t: "い。" },
    ],
    translation: "The sky is blue today.",
  },
  {
    kanji: "夢",
    kana: "ゆめ",
    romaji: "yume",
    meaning: "dream",
    level: "N3",
    sentence: [
      { t: "日本", r: "にほん" },
      { t: "で" },
      { t: "話", r: "はな" },
      { t: "すのが" },
      { t: "夢", r: "ゆめ", hl: true },
      { t: "です。" },
    ],
    translation: "Speaking in Japan is my dream.",
  },
]

/** A real flashcard visitors can flip and page through, right on the landing page. */
export function TryCard() {
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const card = CARDS[index]

  const go = (delta: number) => {
    setFlipped(false)
    // Change the card after the flip back has started so the back never shows the next answer
    window.setTimeout(() => setIndex((i) => (i + delta + CARDS.length) % CARDS.length), 180)
  }

  return (
    <div className="w-full max-w-md">
      <div className="flip-scene">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? "Show the kanji" : "Reveal the reading and meaning"}
          className="flip-card relative block aspect-[4/5] w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
          data-flipped={flipped}
        >
          {/* Front */}
          <span className="flip-face absolute inset-0 flex flex-col border border-border bg-card p-6 shadow-2xl">
            <span className="flex items-center justify-between">
              <span className="eyebrow text-muted-foreground">
                {String(index + 1).padStart(2, "0")} / {String(CARDS.length).padStart(2, "0")}
              </span>
              <span className="eyebrow border border-primary/50 px-1.5 py-0.5 text-primary">{card.level}</span>
            </span>
            <span
              lang="ja"
              className="flex flex-1 items-center justify-center font-display text-[9rem] font-bold leading-none md:text-[11rem]"
            >
              {card.kanji}
            </span>
            <span className="eyebrow text-center text-muted-foreground">Tap to reveal</span>
          </span>

          {/* Back */}
          <span className="flip-face flip-back absolute inset-0 flex flex-col border border-primary/60 bg-card p-6 shadow-2xl">
            <span className="flex items-center justify-between">
              <span className="eyebrow text-muted-foreground">Reading</span>
              <span className="eyebrow text-primary">{card.level}</span>
            </span>
            <span className="mt-6 flex items-baseline gap-4">
              <span lang="ja" className="font-display text-7xl font-bold">
                {card.kanji}
              </span>
              <span className="flex flex-col">
                <span lang="ja" className="text-2xl">
                  {card.kana}
                </span>
                <span className="eyebrow text-muted-foreground">{card.romaji}</span>
              </span>
            </span>
            <span className="mt-4 font-display text-3xl text-primary">{card.meaning}</span>
            <span className="mt-auto border-t border-border pt-5">
              <span lang="ja" className="block text-xl leading-[2.4]">
                {card.sentence.map((part, i) =>
                  part.r ? (
                    <ruby key={i} className={cn(part.hl && "text-primary")}>
                      {part.t}
                      <rt className="text-[0.55em] text-muted-foreground">{part.r}</rt>
                    </ruby>
                  ) : (
                    <span key={i}>{part.t}</span>
                  )
                )}
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">{card.translation}</span>
            </span>
          </span>
        </button>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => go(-1)}
          className="inline-flex h-10 w-10 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
          aria-label="Previous card"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="eyebrow inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Flip
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          className="inline-flex h-10 w-10 items-center justify-center border border-border text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
          aria-label="Next card"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
