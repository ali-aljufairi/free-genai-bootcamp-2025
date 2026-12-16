"use client"

import { Translation } from "@/components/study/translation"
import { ReadingText } from "@/components/study/furigana"
import type { ReactNode } from "react"
import { ArrowUpRight } from "lucide-react"
import { type UnifiedItem, entryTerm } from "@/hooks/api/useVocabularyBrowser"
import { PartOfSpeech } from "@/types/pos-enum"
import { AudioPlayer } from "./audio-player"
import { formatVerbGloss } from "./verb-gloss"
import styles from "./library.module.css"
import rows from "./vocabulary.module.css"

export function VocabularyCard({ entry, children }: { entry: UnifiedItem; children: ReactNode }) {
  const term = entryTerm(entry)
  const word = entry.kind === "word" ? entry.item : null
  const kanji = entry.kind === "kanji" ? entry.item : null
  const part = word?.part_of_speech || word?.parts?.type
  const english = word?.english
  const meaning =
    (english && part === PartOfSpeech.VERB ? formatVerbGloss(english) : english) ||
    (Array.isArray(kanji?.meanings) ? kanji.meanings.join(", ") : kanji?.meanings) ||
    kanji?.heisig_en
  return (
    <li className={rows.entry}>
      <div className={rows.term}>
        <h3 className={styles.term} lang="ja">
          {word?.kana ? (
            <ReadingText text={term} kana={word.kana} level={entry.item.jlpt ?? undefined} />
          ) : (
            term
          )}
        </h3>
        <AudioPlayer text={word?.kana || term} audioPath={entry.item.audio_path} />
      </div>
      <div className={rows.reading}>
        {word?.kana && word.kana !== term && <span lang="ja">{word.kana}</span>}
        {word?.romaji && <span className="text-sm text-muted-foreground">{word.romaji}</span>}
        {kanji?.onyomi && (
          <span lang="ja">
            <small>音</small>
            {kanji.onyomi}
          </span>
        )}
        {kanji?.kunyomi && (
          <span lang="ja">
            <small>訓</small>
            {kanji.kunyomi}
          </span>
        )}
      </div>
      <div className={rows.definition}>
        {meaning && (
          <p>
            <Translation>{meaning}</Translation>
          </p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          {!!entry.item.jlpt && <span className={styles.kicker}>N{entry.item.jlpt}</span>}
          <span className="capitalize">{part || entry.kind}</span>
          {!!kanji?.stroke_count && (
            <span>
              {kanji.stroke_count} {kanji.stroke_count === 1 ? "stroke" : "strokes"}
            </span>
          )}
          {!!kanji?.frequency && <span>Rank {kanji.frequency.toLocaleString()}</span>}
        </div>
      </div>
      <div className={rows.tools}>
        {children}
        <a
          href={`https://jisho.org/search/${encodeURIComponent(term)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.icon}
          aria-label={`Look up ${term} on Jisho (opens in new tab)`}
          title="Look up on Jisho"
        >
          <ArrowUpRight size={20} aria-hidden />
        </a>
      </div>
    </li>
  )
}
