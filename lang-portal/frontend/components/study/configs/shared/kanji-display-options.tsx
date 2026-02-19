"use client"

import { useMemo } from "react"
import { cn } from "@/lib/utils"
import {
  KANJI_PRACTICE_MODE_PRESETS,
  type KanjiPracticeMode,
  type KanjiPracticePresetMode,
} from "@/lib/flashcard-practice-modes"

type KanjiFieldKey = "character" | "onyomi" | "kunyomi" | "english"
type FieldState = "show" | "hidden" | "answer"

interface KanjiShowOptions {
  showCharacter: boolean
  showOnyomi: boolean
  showKunyomi: boolean
  showKanjiEnglish: boolean
}

interface KanjiAskOptions {
  askForCharacter: boolean
  askForOnyomi: boolean
  askForKunyomi: boolean
  askForKanjiEnglish: boolean
}

interface KanjiDisplayOptionsProps {
  practiceMode: KanjiPracticeMode
  showOptions: KanjiShowOptions
  askOptions: KanjiAskOptions
  onPracticeModeChange: (mode: KanjiPracticePresetMode) => void
  onShowOptionsChange: (options: Partial<KanjiShowOptions>) => void
  onAskOptionsChange: (options: Partial<KanjiAskOptions>) => void
  isMobile?: boolean
}

const KANJI_FIELDS: Array<{ key: KanjiFieldKey; label: string }> = [
  { key: "character", label: "Character" },
  { key: "onyomi", label: "On-yomi" },
  { key: "kunyomi", label: "Kun-yomi" },
  { key: "english", label: "English" },
]

const SHOW_KEY_MAP: Record<KanjiFieldKey, keyof KanjiShowOptions> = {
  character: "showCharacter",
  onyomi: "showOnyomi",
  kunyomi: "showKunyomi",
  english: "showKanjiEnglish",
}

const ASK_KEY_MAP: Record<KanjiFieldKey, keyof KanjiAskOptions> = {
  character: "askForCharacter",
  onyomi: "askForOnyomi",
  kunyomi: "askForKunyomi",
  english: "askForKanjiEnglish",
}

const KANJI_GOALS: Array<{ id: string; label: string; mode: KanjiPracticePresetMode }> = [
  { id: "meaning", label: "Meaning", mode: "kanji_character_to_meaning" },
  { id: "character", label: "Recall Character", mode: "kanji_meaning_to_character" },
  { id: "onyomi", label: "On-yomi", mode: "kanji_character_to_onyomi" },
  { id: "kunyomi", label: "Kun-yomi", mode: "kanji_character_to_kunyomi" },
  { id: "mixed", label: "Mixed", mode: "kanji_mixed_readings" },
]

const BOARD_STATES: FieldState[] = ["show", "hidden", "answer"]

const STATE_META: Record<FieldState, { label: string; tone: string; chip: string }> = {
  show: {
    label: "Show",
    tone: "border-primary/30 bg-primary/10 text-primary",
    chip: "border-primary/40 bg-primary/10 text-primary",
  },
  hidden: {
    label: "Hidden",
    tone: "border-border/60 bg-muted/20 text-muted-foreground",
    chip: "border-border/60 bg-muted/25 text-muted-foreground",
  },
  answer: {
    label: "Answer",
    tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600",
    chip: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600",
  },
}

export function KanjiDisplayOptions({
  practiceMode,
  showOptions,
  askOptions,
  onPracticeModeChange,
  onShowOptionsChange,
  onAskOptionsChange,
  isMobile = false,
}: KanjiDisplayOptionsProps) {
  const selectedPreset = useMemo(
    () => KANJI_PRACTICE_MODE_PRESETS.find((preset) => preset.id === practiceMode) ?? null,
    [practiceMode]
  )

  const getFieldState = (field: KanjiFieldKey): FieldState => {
    if (askOptions[ASK_KEY_MAP[field]]) return "answer"
    if (showOptions[SHOW_KEY_MAP[field]]) return "show"
    return "hidden"
  }

  const setFieldState = (field: KanjiFieldKey, state: FieldState) => {
    const showKey = SHOW_KEY_MAP[field]
    const askKey = ASK_KEY_MAP[field]

    onShowOptionsChange({ [showKey]: state === "show" } as Partial<KanjiShowOptions>)
    onAskOptionsChange({ [askKey]: state === "answer" } as Partial<KanjiAskOptions>)
  }

  const cycleFieldState = (field: KanjiFieldKey) => {
    const current = getFieldState(field)
    const index = BOARD_STATES.indexOf(current)
    const next = BOARD_STATES[(index + 1) % BOARD_STATES.length]
    setFieldState(field, next)
  }

  const boardGroups = useMemo(() => {
    return {
      show: KANJI_FIELDS.filter((field) => getFieldState(field.key) === "show"),
      hidden: KANJI_FIELDS.filter((field) => getFieldState(field.key) === "hidden"),
      answer: KANJI_FIELDS.filter((field) => getFieldState(field.key) === "answer"),
    }
  }, [showOptions, askOptions])

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 pb-2 border-b border-border/60">
        <h3 className="font-semibold">Kanji Configuration</h3>
        <span className="text-xs text-muted-foreground ml-auto">
          {selectedPreset ? selectedPreset.label : "Custom"}
        </span>
      </div>

      <div className={cn("grid gap-2", isMobile ? "grid-cols-2" : "grid-cols-5")}>
        {KANJI_GOALS.map((goal) => (
          <button
            key={goal.id}
            type="button"
            onClick={() => onPracticeModeChange(goal.mode)}
            className={cn(
              "rounded-md border px-2.5 py-2 text-xs text-left",
              practiceMode === goal.mode
                ? "border-primary bg-primary/10 text-primary"
                : "border-border/60 text-muted-foreground hover:bg-accent/30"
            )}
          >
            {goal.label}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-border/60 p-3 space-y-3">
        <div className={cn("grid gap-2", isMobile ? "grid-cols-1" : "grid-cols-3")}>
          {BOARD_STATES.map((state) => (
            <div key={state} className={cn("rounded-lg border p-2.5", STATE_META[state].tone)}>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold uppercase tracking-wide">{STATE_META[state].label}</p>
                <span className="text-[10px]">{boardGroups[state].length}</span>
              </div>
              <div className="flex flex-wrap gap-1.5 min-h-8">
                {boardGroups[state].length > 0 ? (
                  boardGroups[state].map((field) => (
                    <button
                      key={field.key}
                      type="button"
                      onClick={() => cycleFieldState(field.key)}
                      className={cn("rounded-md border px-2 py-1 text-xs", STATE_META[state].chip)}
                    >
                      {field.label}
                    </button>
                  ))
                ) : (
                  <span className="text-xs opacity-75">None</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-muted-foreground">Tap any chip to move it between Show, Hidden, and Answer.</p>
      </div>

      <div className="space-y-2">
        {KANJI_FIELDS.map((field) => {
          const current = getFieldState(field.key)
          return (
            <div key={field.key} className="rounded-lg border border-border/60 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{field.label}</p>
                <div className="flex gap-1">
                  {BOARD_STATES.map((state) => (
                    <button
                      key={state}
                      type="button"
                      onClick={() => setFieldState(field.key, state)}
                      className={cn(
                        "h-7 px-2 rounded-md border text-xs",
                        current === state
                          ? STATE_META[state].chip
                          : "border-border/60 text-muted-foreground hover:bg-accent/30"
                      )}
                    >
                      {STATE_META[state].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
