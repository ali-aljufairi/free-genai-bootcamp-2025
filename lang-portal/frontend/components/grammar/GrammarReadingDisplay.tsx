import type { ReactNode } from "react"
import type { GrammarReading } from "@/hooks/api/useGrammar"

export function GrammarReadingDisplay({ readings, text }: { readings: GrammarReading[]; text: string }) {
  const entries = readings
    .filter((entry) => entry.kanji && entry.reading)
    .sort((a, b) => b.kanji.length - a.kanji.length)
  const result: ReactNode[] = []
  const characters = Array.from(text)
  let offset = 0
  let index = 0
  while (index < characters.length) {
    const match = entries.find((entry) => text.startsWith(entry.kanji, offset))
    if (!match) {
      result.push(characters[index])
      offset += characters[index++].length
      continue
    }
    const alternatives = entries.filter((entry) => entry.kanji === match.kanji)
    const reading =
      alternatives.find((entry) => entry.position === index)?.reading ??
      (alternatives.every((entry) => entry.reading === match.reading) ? match.reading : null)
    result.push(
      reading ? (
        <ruby key={index}>
          {match.kanji}
          <rp>(</rp>
          <rt>{reading}</rt>
          <rp>)</rp>
        </ruby>
      ) : (
        match.kanji
      ),
    )
    index += Array.from(match.kanji).length
    offset += match.kanji.length
  }
  return <>{result}</>
}
