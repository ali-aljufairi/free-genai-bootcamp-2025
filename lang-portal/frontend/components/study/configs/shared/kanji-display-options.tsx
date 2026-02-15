"use client"

import { CheckCircle2, Layers3 } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  KANJI_PRACTICE_MODE_PRESETS,
  KanjiPracticeMode,
} from "@/lib/flashcard-practice-modes"

interface KanjiDisplayOptionsProps {
  practiceMode: KanjiPracticeMode
  onPracticeModeChange: (mode: KanjiPracticeMode) => void
  isMobile?: boolean
}

export function KanjiDisplayOptions({
  practiceMode,
  onPracticeModeChange,
  isMobile = false,
}: KanjiDisplayOptionsProps) {
  const selectedPreset =
    KANJI_PRACTICE_MODE_PRESETS.find((preset) => preset.id === practiceMode) ??
    KANJI_PRACTICE_MODE_PRESETS[0]

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 pb-2 border-b border-border/60">
        <Layers3 className="w-5 h-5 text-primary" />
        <h3 className="font-semibold">Kanji Practice Mode</h3>
        <span className="text-xs text-muted-foreground ml-auto">5 modes</span>
      </div>

      <p className="text-xs text-muted-foreground">
        Pick one mode. Each mode clearly separates what is shown on the card from what you need to recall.
      </p>

      <div className={cn("grid gap-3", isMobile ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2")}>
        {KANJI_PRACTICE_MODE_PRESETS.map((preset) => {
          const isSelected = preset.id === practiceMode
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onPracticeModeChange(preset.id)}
              className={cn(
                "text-left rounded-lg border p-3 transition-all",
                isSelected
                  ? "border-primary bg-primary/5 shadow-sm"
                  : "border-border/60 hover:border-primary/40 hover:bg-accent/30"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{preset.label}</p>
                  <p className="text-xs text-muted-foreground mt-1">{preset.description}</p>
                </div>
                {isSelected && <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />}
              </div>

              <div className="mt-3 space-y-1 text-xs">
                <p>
                  <span className="font-medium">Card shows:</span> {preset.cardShows}
                </p>
                <p>
                  <span className="font-medium">You answer:</span> {preset.answerWith}
                </p>
              </div>
            </button>
          )
        })}
      </div>

      <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
        <p className="text-xs text-muted-foreground">Selected mode</p>
        <p className="text-sm font-semibold mt-1">{selectedPreset.label}</p>
        <p className="text-xs text-muted-foreground mt-1">
          Card shows {selectedPreset.cardShows}
          {" -> "}
          you answer {selectedPreset.answerWith}.
        </p>
      </div>
    </div>
  )
}
