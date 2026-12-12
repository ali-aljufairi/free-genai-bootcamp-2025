import { BookOpen, CheckCircle, Languages, Puzzle, SlidersHorizontal, User } from "lucide-react"
import { AccountTab } from "./account-tab"
import { UserSettingsTab } from "./user-settings-tab"
import { WordFlashcardSettings } from "./word-flashcard-settings"
import { KanjiFlashcardSettings } from "./kanji-flashcard-settings"
import { GrammarQuizSettings } from "./grammar-quiz-settings"
import { WordBuilderSettings } from "./word-builder-settings"

export const settingsSections = [
  { id: "account", title: "Account", description: "Profile, billing and security", icon: User, component: AccountTab },
  { id: "preferences", title: "Preferences", description: "JLPT level, daily goal and language", icon: SlidersHorizontal, component: UserSettingsTab },
  { id: "words", title: "Word flashcards", description: "Courses, word types and prompts", icon: BookOpen, component: WordFlashcardSettings },
  { id: "kanji", title: "Kanji flashcards", description: "Groups, readings and prompts", icon: Languages, component: KanjiFlashcardSettings },
  { id: "grammar", title: "Grammar quiz", description: "Question types and review options", icon: CheckCircle, component: GrammarQuizSettings },
  { id: "word-builder", title: "Word builder", description: "Time limit, hints and answer checks", icon: Puzzle, component: WordBuilderSettings },
]
