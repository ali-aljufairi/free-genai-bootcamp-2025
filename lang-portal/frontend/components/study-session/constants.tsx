import { Brain, Edit, ScrollText, Search, MessageSquare, Mic, CheckCircle, Languages, Puzzle } from "lucide-react"

// During the Postgres migration we only allow the new v2 flashcards (words & kanji).
// All other features are temporarily disabled and hidden or marked as such.
export const ENABLED_FEATURES = new Set(["words", "kanji", "grammar", "reading", "chat", "word-builder", "agent", "drawing", "speech", "companion-study"]);

export type StudyOption = {
    title: string;
    description: string;
    icon: React.ReactNode;
    type: string;
    disabled?: boolean;
    reason?: string;
};

export const studyOptions: StudyOption[] = [
    {
        title: "Word Flashcards",
        description: "Practice vocabulary with word flashcards",
        icon: <Brain className="h-4 w-4" />,
        type: "words"
    },
    {
        title: "Kanji Flashcards",
        description: "Practice kanji characters and meanings",
        icon: <Languages className="h-4 w-4" />,
        type: "kanji"
    },
    {
        title: "Grammar Quiz",
        description: "Practice Japanese grammar with interactive quizzes",
        icon: <CheckCircle className="h-4 w-4" />,
        type: "grammar"
    },
    {
        title: "Reading Quiz",
        description: "Practice Japanese reading comprehension with interactive quizzes",
        icon: <ScrollText className="h-4 w-4" />,
        type: "reading"
    },
    {
        title: "Sentence Constructor",
        description: "Practice constructing sentences with AI assistance",
        icon: <MessageSquare className="h-4 w-4" />,
        type: "chat"
    },
    {
        title: "Word Builder",
        description: "Form any valid word from kanji (2–4 characters) in this timed game",
        icon: <Puzzle className="h-4 w-4" />,
        type: "word-builder"
    },
    {
        title: "Writing Practice",
        description: "Practice writing kanji, words, and sentences with stroke guides",
        icon: <Edit className="h-4 w-4" />,
        type: "drawing"
    },
    {
        title: "Learning Resources",
        description: "Get personalized learning plans based on your progress",
        icon: <Search className="h-4 w-4" />,
        type: "agent"
    },
    {
        title: "Speech to Image",
        description: "Turn spoken words into images",
        icon: <Mic className="h-4 w-4" />,
        type: "speech"
    },
    {
        title: "Companion",
        description: "Voice AI companion for conversation practice",
        icon: <Mic className="h-4 w-4" />,
        type: "companion-study"
    }
] as const;
