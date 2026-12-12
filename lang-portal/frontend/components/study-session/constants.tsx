export type StudyOption = {
  type: string
  title: string
  japanese: string
  description: string
  sessionPrefix?: string
}

export const studyOptions: StudyOption[] = [
  {
    type: "words",
    title: "Word flashcards",
    japanese: "単語",
    description: "Match words to their readings and meanings.",
  },
  {
    type: "kanji",
    title: "Kanji flashcards",
    japanese: "漢字",
    description: "Test yourself on individual characters.",
  },
  {
    type: "grammar",
    title: "Grammar quiz",
    japanese: "文法",
    description: "Choose the right expression to complete a sentence.",
  },
  {
    type: "reading",
    title: "Reading quiz",
    japanese: "読解",
    description: "Read a short passage and answer questions about it.",
  },
  {
    type: "chat",
    title: "Sentence constructor",
    japanese: "作文",
    description: "Write sentences with feedback from an AI tutor.",
    sessionPrefix: "chat",
  },
  {
    type: "word-builder",
    title: "Word builder",
    japanese: "熟語",
    description: "Combine kanji to make words before time runs out.",
  },
  {
    type: "drawing",
    title: "Writing practice",
    japanese: "書写",
    description: "Follow the strokes and practice writing by hand.",
    sessionPrefix: "drawing",
  },
  {
    type: "agent",
    title: "Learning resources",
    japanese: "計画",
    description: "Get a study plan by email based on your goals.",
    sessionPrefix: "agent",
  },
  {
    type: "speech",
    title: "Speech to image",
    japanese: "音声",
    description: "Describe a scene aloud and see it as an image.",
    sessionPrefix: "speech",
  },
  {
    type: "companion-study",
    title: "Conversation companion",
    japanese: "会話",
    description: "Speak Japanese with an AI conversation partner.",
    sessionPrefix: "companion",
  },
]
