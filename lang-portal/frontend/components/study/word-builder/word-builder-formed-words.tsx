"use client"

import { ScrollArea } from "@/components/ui/scroll-area"
import { Button } from "@/components/ui/button"
import { X } from "lucide-react"
import type { WordBuilderValidWord } from "@/types/api"
import { useWordBuilderStore } from "@/stores/word-builder-store"
import { StudyPanel, StudySection } from "../shared/study-panel"

interface WordBuilderFormedWordsProps {
  words: WordBuilderValidWord[]
}

export function WordBuilderFormedWords({ words }: WordBuilderFormedWordsProps) {
  const { removeFormedWord } = useWordBuilderStore()

  if (words.length === 0) {
    return (
      <StudyPanel>
        <StudySection>
          <h3 className="text-sm font-medium">Formed words</h3>
          <p className="mt-3 text-center text-sm text-muted-foreground">
            No words formed yet. Drag kanji to build words!
          </p>
        </StudySection>
      </StudyPanel>
    )
  }

  return (
    <StudyPanel>
      <StudySection>
        <h3 className="text-sm font-medium">Formed words ({words.length})</h3>
        <ScrollArea className="mt-3 h-[200px]">
          <div className="space-y-2">
            {words.map((word, index) => (
              <div
                key={index}
                className="relative flex items-start justify-between rounded-xs border border-border p-3 transition-colors hover:bg-muted/50"
              >
                <div className="flex-1">
                  <div className="text-lg font-semibold">{word.kanji}</div>
                  <div className="text-sm text-muted-foreground">{word.kana}</div>
                  <div className="mt-1 text-sm font-medium">{word.english}</div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-2 h-6 w-6 shrink-0"
                  onClick={() => removeFormedWord(index)}
                  title="Delete word"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </ScrollArea>
      </StudySection>
    </StudyPanel>
  )
}
