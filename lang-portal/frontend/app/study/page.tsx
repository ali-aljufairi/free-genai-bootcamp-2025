import { pageMeta } from "@/lib/site"
import { StudySessionHub } from "@/components/study-session/study-session-hub"

export const metadata = pageMeta(
  "/study",
  "Japanese study tools",
  "Practice Japanese with flashcards, vocabulary, grammar, reading, writing and conversation. Explore all ten Sorami study activities.",
)

export default function StudyPage() {
  return <StudySessionHub />
}
