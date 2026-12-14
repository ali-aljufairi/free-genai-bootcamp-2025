import {
  BookOpen,
  Layers,
  MessagesSquare,
  Mic,
  NotebookPen,
  PencilLine,
  Puzzle,
  Radio,
  Route,
  SpellCheck,
} from "lucide-react"

export const studyOptions = [
  { type: "words", title: "Vocabulary", description: "Match words to readings and meanings.", icon: Layers },
  {
    type: "kanji",
    title: "Kanji",
    description: "Recognize characters and their readings.",
    icon: SpellCheck,
  },
  {
    type: "grammar",
    title: "Grammar",
    description: "Complete sentences with the right structure.",
    icon: NotebookPen,
  },
  { type: "reading", title: "Reading", description: "Answer questions about JLPT passages.", icon: BookOpen },
  {
    type: "chat",
    title: "Chat tutor",
    description: "Build sentences and ask for corrections.",
    icon: MessagesSquare,
    session: true,
  },
  {
    type: "word-builder",
    title: "Word Builder",
    description: "Make words from kanji against the clock.",
    icon: Puzzle,
  },
  {
    type: "drawing",
    title: "Handwriting",
    description: "Trace characters and check your writing.",
    icon: PencilLine,
    session: true,
  },
  {
    type: "agent",
    title: "Study planner",
    description: "Plan your next steps around a goal.",
    icon: Route,
    session: true,
  },
  {
    type: "speech",
    title: "Speak and describe",
    description: "Describe a scene and get feedback.",
    icon: Mic,
    session: true,
  },
  {
    type: "companion-study",
    title: "Conversation",
    description: "Talk out loud with an AI partner.",
    icon: Radio,
    session: true,
  },
]

export type StudyOption = (typeof studyOptions)[number]
