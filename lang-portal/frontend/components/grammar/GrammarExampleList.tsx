"use client"

import { useTranslations } from "@/components/study/translation"
import { useState } from "react"
import type { GrammarExample, GrammarReading } from "@/hooks/api/useGrammar"
import { AudioPlayer } from "@/components/vocabulary/audio-player"
import { GrammarReadingDisplay } from "./GrammarReadingDisplay"
import { ReadingText, useFuriganaMode } from "@/components/study/furigana"
import styles from "@/components/vocabulary/library.module.css"
import grammar from "./grammar.module.css"

export function GrammarExampleList({
  examples,
  readings,
}: {
  examples: GrammarExample[]
  readings: GrammarReading[]
}) {
  const mode = useFuriganaMode()
  const [override, setShowReadings] = useState<boolean>()
  const showReadings = override ?? mode !== "off"
  const { visible: translate, show: setTranslate } = useTranslations()
  return (
    <section className={grammar.section}>
      <div>
        <h2>Examples</h2>
        <div className={grammar.switches}>
          {!!readings.length && (
            <button
              type="button"
              className={styles.action}
              aria-pressed={showReadings}
              onClick={() => setShowReadings(!showReadings)}
            >
              {showReadings ? "Hide" : "Show"} readings
            </button>
          )}
          {examples.some((example) => example.english) && (
            <button
              type="button"
              className={styles.action}
              aria-pressed={translate}
              onClick={() => setTranslate(!translate)}
            >
              {translate ? "Hide" : "Show"} English
            </button>
          )}
        </div>
      </div>
      <ol>
        {examples.map((example, index) => (
          <li key={example.id} className={grammar.example}>
            <span aria-hidden className={styles.kicker}>
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0">
              <p className={grammar.sentence} lang="ja">
                {showReadings && readings.length && (override || mode === "all") ? (
                  <GrammarReadingDisplay text={example.japanese} readings={readings} />
                ) : (
                  <ReadingText text={example.japanese} spans={example.spans} hidden={!showReadings} />
                )}
              </p>
              {example.english && translate && (
                <p className="mt-1 text-base text-muted-foreground sm:text-lg">{example.english}</p>
              )}
            </div>
            <AudioPlayer text={example.japanese} />
          </li>
        ))}
      </ol>
    </section>
  )
}
