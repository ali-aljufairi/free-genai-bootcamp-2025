export type WordPracticePresetMode =
  | "word_japanese_to_english"
  | "word_english_to_japanese"
  | "word_kanji_to_kana"
  | "word_kana_to_kanji"
  | "word_mixed_recall"
export type WordPracticeMode = WordPracticePresetMode | "custom"

export type KanjiPracticePresetMode =
  | "kanji_character_to_meaning"
  | "kanji_meaning_to_character"
  | "kanji_character_to_onyomi"
  | "kanji_character_to_kunyomi"
  | "kanji_mixed_readings"
export type KanjiPracticeMode = KanjiPracticePresetMode | "custom"

export interface WordPracticeOptionState {
  showKana: boolean
  showKanji: boolean
  showRomaji: boolean
  showEnglish: boolean
  askForKana: boolean
  askForKanji: boolean
  askForRomaji: boolean
  askForEnglish: boolean
}

export interface KanjiPracticeOptionState {
  showCharacter: boolean
  showOnyomi: boolean
  showKunyomi: boolean
  showKanjiEnglish: boolean
  askForCharacter: boolean
  askForOnyomi: boolean
  askForKunyomi: boolean
  askForKanjiEnglish: boolean
}

export interface WordPracticeModePreset {
  id: WordPracticePresetMode
  label: string
  description: string
  cardShows: string
  answerWith: string
  options: WordPracticeOptionState
}

export interface KanjiPracticeModePreset {
  id: KanjiPracticePresetMode
  label: string
  description: string
  cardShows: string
  answerWith: string
  options: KanjiPracticeOptionState
}

export const DEFAULT_WORD_PRACTICE_MODE: WordPracticePresetMode = "word_japanese_to_english"
export const DEFAULT_KANJI_PRACTICE_MODE: KanjiPracticePresetMode = "kanji_character_to_meaning"

export const WORD_PRACTICE_MODE_PRESETS: WordPracticeModePreset[] = [
  {
    id: "word_japanese_to_english",
    label: "Japanese -> English",
    description: "Build fast meaning recognition from Japanese prompts.",
    cardShows: "Kana + Kanji",
    answerWith: "English",
    options: {
      showKana: true,
      showKanji: true,
      showRomaji: false,
      showEnglish: false,
      askForKana: false,
      askForKanji: false,
      askForRomaji: false,
      askForEnglish: true,
    },
  },
  {
    id: "word_english_to_japanese",
    label: "English -> Japanese",
    description: "Produce Japanese forms from meaning prompts.",
    cardShows: "English",
    answerWith: "Kana + Kanji",
    options: {
      showKana: false,
      showKanji: false,
      showRomaji: false,
      showEnglish: true,
      askForKana: true,
      askForKanji: true,
      askForRomaji: false,
      askForEnglish: false,
    },
  },
  {
    id: "word_kanji_to_kana",
    label: "Kanji -> Kana Reading",
    description: "Improve reading accuracy from written words.",
    cardShows: "Kanji + English",
    answerWith: "Kana",
    options: {
      showKana: false,
      showKanji: true,
      showRomaji: false,
      showEnglish: true,
      askForKana: true,
      askForKanji: false,
      askForRomaji: false,
      askForEnglish: false,
    },
  },
  {
    id: "word_kana_to_kanji",
    label: "Kana -> Kanji Writing",
    description: "Train conversion from reading to written kanji form.",
    cardShows: "Kana + English",
    answerWith: "Kanji",
    options: {
      showKana: true,
      showKanji: false,
      showRomaji: false,
      showEnglish: true,
      askForKana: false,
      askForKanji: true,
      askForRomaji: false,
      askForEnglish: false,
    },
  },
  {
    id: "word_mixed_recall",
    label: "Mixed Recall",
    description: "High-challenge blend of meaning and Japanese output.",
    cardShows: "Romaji hint",
    answerWith: "English + Kana + Kanji",
    options: {
      showKana: false,
      showKanji: false,
      showRomaji: true,
      showEnglish: false,
      askForKana: true,
      askForKanji: true,
      askForRomaji: false,
      askForEnglish: true,
    },
  },
]

export const KANJI_PRACTICE_MODE_PRESETS: KanjiPracticeModePreset[] = [
  {
    id: "kanji_character_to_meaning",
    label: "Character -> Meaning",
    description: "Recognize meaning directly from kanji character.",
    cardShows: "Character",
    answerWith: "English meaning",
    options: {
      showCharacter: true,
      showOnyomi: false,
      showKunyomi: false,
      showKanjiEnglish: false,
      askForCharacter: false,
      askForOnyomi: false,
      askForKunyomi: false,
      askForKanjiEnglish: true,
    },
  },
  {
    id: "kanji_meaning_to_character",
    label: "Meaning -> Character",
    description: "Recall the correct kanji from English meaning.",
    cardShows: "English meaning",
    answerWith: "Character",
    options: {
      showCharacter: false,
      showOnyomi: false,
      showKunyomi: false,
      showKanjiEnglish: true,
      askForCharacter: true,
      askForOnyomi: false,
      askForKunyomi: false,
      askForKanjiEnglish: false,
    },
  },
  {
    id: "kanji_character_to_onyomi",
    label: "Character -> On-yomi",
    description: "Practice Sino-Japanese reading from character cues.",
    cardShows: "Character + English meaning",
    answerWith: "On-yomi",
    options: {
      showCharacter: true,
      showOnyomi: false,
      showKunyomi: false,
      showKanjiEnglish: true,
      askForCharacter: false,
      askForOnyomi: true,
      askForKunyomi: false,
      askForKanjiEnglish: false,
    },
  },
  {
    id: "kanji_character_to_kunyomi",
    label: "Character -> Kun-yomi",
    description: "Practice native-Japanese reading from character cues.",
    cardShows: "Character + English meaning",
    answerWith: "Kun-yomi",
    options: {
      showCharacter: true,
      showOnyomi: false,
      showKunyomi: false,
      showKanjiEnglish: true,
      askForCharacter: false,
      askForOnyomi: false,
      askForKunyomi: true,
      askForKanjiEnglish: false,
    },
  },
  {
    id: "kanji_mixed_readings",
    label: "Mixed Readings",
    description: "High-challenge review across meaning and both readings.",
    cardShows: "Character",
    answerWith: "English + On-yomi + Kun-yomi",
    options: {
      showCharacter: true,
      showOnyomi: false,
      showKunyomi: false,
      showKanjiEnglish: false,
      askForCharacter: false,
      askForOnyomi: true,
      askForKunyomi: true,
      askForKanjiEnglish: true,
    },
  },
]

export function resolveWordPracticeMode(mode: WordPracticePresetMode): WordPracticeOptionState {
  return WORD_PRACTICE_MODE_PRESETS.find((preset) => preset.id === mode)?.options ??
    WORD_PRACTICE_MODE_PRESETS[0].options
}

export function resolveKanjiPracticeMode(mode: KanjiPracticePresetMode): KanjiPracticeOptionState {
  return KANJI_PRACTICE_MODE_PRESETS.find((preset) => preset.id === mode)?.options ??
    KANJI_PRACTICE_MODE_PRESETS[0].options
}

export function detectWordPracticeModeFromOptions(
  options: WordPracticeOptionState
): WordPracticePresetMode | null {
  const preset = WORD_PRACTICE_MODE_PRESETS.find((candidate) =>
    candidate.options.showKana === options.showKana &&
    candidate.options.showKanji === options.showKanji &&
    candidate.options.showRomaji === options.showRomaji &&
    candidate.options.showEnglish === options.showEnglish &&
    candidate.options.askForKana === options.askForKana &&
    candidate.options.askForKanji === options.askForKanji &&
    candidate.options.askForRomaji === options.askForRomaji &&
    candidate.options.askForEnglish === options.askForEnglish
  )
  return preset?.id ?? null
}

export function detectKanjiPracticeModeFromOptions(
  options: KanjiPracticeOptionState
): KanjiPracticePresetMode | null {
  const preset = KANJI_PRACTICE_MODE_PRESETS.find((candidate) =>
    candidate.options.showCharacter === options.showCharacter &&
    candidate.options.showOnyomi === options.showOnyomi &&
    candidate.options.showKunyomi === options.showKunyomi &&
    candidate.options.showKanjiEnglish === options.showKanjiEnglish &&
    candidate.options.askForCharacter === options.askForCharacter &&
    candidate.options.askForOnyomi === options.askForOnyomi &&
    candidate.options.askForKunyomi === options.askForKunyomi &&
    candidate.options.askForKanjiEnglish === options.askForKanjiEnglish
  )
  return preset?.id ?? null
}
