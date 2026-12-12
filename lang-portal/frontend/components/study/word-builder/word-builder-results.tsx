"use client"

import { Button } from "@/components/ui/button"
import { RotateCcw } from "lucide-react"
import { motion } from "framer-motion"
import type { WordBuilderValidWord } from "@/types/api"
import { StudyPanel, StudySection } from "../shared/study-panel"

interface WordBuilderResultsProps {
  wordsFormed: number
  totalAttempts: number
  timeSpent: number
  formedWords: WordBuilderValidWord[]
  onRestart: () => void
}

export function WordBuilderResults({
  wordsFormed,
  totalAttempts,
  timeSpent,
  formedWords,
  onRestart,
}: WordBuilderResultsProps) {
  const accuracy = totalAttempts > 0 ? Math.round((wordsFormed / totalAttempts) * 100) : 0
  const minutes = Math.floor(timeSpent / 60)
  const seconds = timeSpent % 60
  const timeDisplay = `${minutes}:${seconds.toString().padStart(2, '0')}`

  const stats = [
    { label: "Words formed", value: String(wordsFormed) },
    { label: "Attempts", value: String(totalAttempts) },
    { label: "Accuracy", value: `${accuracy}%` },
    { label: "Time spent", value: timeDisplay },
  ]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
    >
      <StudyPanel>
        <StudySection>
          <p className="text-sm text-muted-foreground">Game complete</p>
          <h2 className="mt-1 text-2xl font-semibold">Results</h2>
        </StudySection>

        {/* Statistics: one row divided by hairlines */}
        <div className="grid grid-cols-2 divide-x divide-y divide-border border-b border-border md:grid-cols-4 md:divide-y-0">
          {stats.map(({ label, value }) => (
            <div key={label} className="p-4 text-center md:p-6">
              <div className="text-2xl font-semibold tabular-nums md:text-3xl">{value}</div>
              <div className="mt-1 text-xs text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>

        {formedWords.length > 0 && (
          <StudySection>
            <h3 className="mb-3 text-sm font-medium">Words you formed</h3>
            <ul className="grid max-h-[300px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {formedWords.map((word, index) => (
                <li key={index} className="rounded-xs border border-border p-3">
                  <div className="text-lg font-semibold">{word.kanji}</div>
                  <div className="text-sm text-muted-foreground">{word.kana}</div>
                  <div className="text-sm">{word.english}</div>
                </li>
              ))}
            </ul>
          </StudySection>
        )}

        <StudySection>
          <Button onClick={onRestart} className="h-12 w-full text-base">
            <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
            Play Again
          </Button>
        </StudySection>
      </StudyPanel>
    </motion.div>
  )
}
