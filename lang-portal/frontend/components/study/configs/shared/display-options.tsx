"use client"

import { useMemo } from "react"
import { cn } from "@/lib/utils"
import {
  WORD_PRACTICE_MODE_PRESETS,
  type WordPracticeMode,
  type WordPracticePresetMode,
} from "@/lib/flashcard-practice-modes"

type WordFieldKey = "kana" | "kanji" | "romaji" | "english"
type FieldState = "show" | "hidden" | "answer"

interface ShowOptions {
  showKana: boolean
  showKanji: boolean
  showRomaji: boolean
  showEnglish: boolean
}

interface AskOptions {
  askForKana: boolean
  askForKanji: boolean
  askForRomaji: boolean
  askForEnglish: boolean
}

interface DisplayOptionsProps {
  practiceMode: WordPracticeMode
  showOptions: ShowOptions
  askOptions: AskOptions
  onPracticeModeChange: (mode: WordPracticePresetMode) => void
  onShowOptionsChange: (options: Partial<ShowOptions>) => void
  onAskOptionsChange: (options: Partial<AskOptions>) => void
  isMobile?: boolean
}

const WORD_FIELDS: Array<{ key: WordFieldKey; label: string }> = [
  { key: "kana", label: "Kana" },
  { key: "kanji", label: "Kanji" },
  { key: "romaji", label: "Romaji" },
  { key: "english", label: "English" },
]

const SHOW_KEY_MAP: Record<WordFieldKey, keyof ShowOptions> = {
  kana: "showKana",
  kanji: "showKanji",
  romaji: "showRomaji",
  english: "showEnglish",
}

const ASK_KEY_MAP: Record<WordFieldKey, keyof AskOptions> = {
  kana: "askForKana",
  kanji: "askForKanji",
  romaji: "askForRomaji",
  english: "askForEnglish",
}

const WORD_GOALS: Array<{ id: string; label: string; mode: WordPracticePresetMode }> = [
  { id: "read", label: "Reading", mode: "word_kanji_to_kana" },
  { id: "meaning", label: "Meaning", mode: "word_japanese_to_english" },
  { id: "write", label: "Writing", mode: "word_kana_to_kanji" },
  { id: "produce", label: "Production", mode: "word_english_to_japanese" },
  { id: "mixed", label: "Mixed", mode: "word_mixed_recall" },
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

export function DisplayOptions({
  practiceMode,
  showOptions,
  askOptions,
  onPracticeModeChange,
  onShowOptionsChange,
  onAskOptionsChange,
  isMobile = false,
}: DisplayOptionsProps) {
  const selectedPreset = useMemo(
    () => WORD_PRACTICE_MODE_PRESETS.find((preset) => preset.id === practiceMode) ?? null,
    [practiceMode]
  )

  const getFieldState = (field: WordFieldKey): FieldState => {
    if (askOptions[ASK_KEY_MAP[field]]) return "answer"
    if (showOptions[SHOW_KEY_MAP[field]]) return "show"
    return "hidden"
  }

  const setFieldState = (field: WordFieldKey, state: FieldState) => {
    const showKey = SHOW_KEY_MAP[field]
    const askKey = ASK_KEY_MAP[field]

    onShowOptionsChange({ [showKey]: state === "show" } as Partial<ShowOptions>)
    onAskOptionsChange({ [askKey]: state === "answer" } as Partial<AskOptions>)
  }

  const cycleFieldState = (field: WordFieldKey) => {
    const current = getFieldState(field)
    const index = BOARD_STATES.indexOf(current)
    const next = BOARD_STATES[(index + 1) % BOARD_STATES.length]
    setFieldState(field, next)
  }

  const boardGroups = useMemo(() => {
    return {
      show: WORD_FIELDS.filter((field) => getFieldState(field.key) === "show"),
      hidden: WORD_FIELDS.filter((field) => getFieldState(field.key) === "hidden"),
      answer: WORD_FIELDS.filter((field) => getFieldState(field.key) === "answer"),
    }
  }, [showOptions, askOptions])

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 pb-2 border-b border-border/60">
        <h3 className="font-semibold">Word Configuration</h3>
        <span className="text-xs text-muted-foreground ml-auto">
          {selectedPreset ? selectedPreset.label : "Custom"}
        </span>
      </div>

      <div className={cn("grid gap-2", isMobile ? "grid-cols-2" : "grid-cols-5")}>
        {WORD_GOALS.map((goal) => (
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
        {WORD_FIELDS.map((field) => {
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
