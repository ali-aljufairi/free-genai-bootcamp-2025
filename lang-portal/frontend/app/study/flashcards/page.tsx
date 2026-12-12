"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Brain, Languages } from "lucide-react"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"
import { StudyPanel, StudySection } from "@/components/study/shared/study-panel"

const studyOptions = [
    {
        href: "/study/flashcards/words",
        icon: Brain,
        title: "Word Flashcards",
        description: "Study Japanese words with configurable display options including hiragana, katakana, kanji, and romaji.",
        action: "Start Word Study",
    },
    {
        href: "/study/flashcards/kanji",
        icon: Languages,
        title: "Kanji Flashcards",
        description: "Learn kanji characters with their meanings, on-yomi, and kun-yomi readings based on JLPT levels.",
        action: "Start Kanji Study",
    },
]

export default function FlashcardsPage() {
    return (
        <SubscriptionGate feature="Flashcards">
            <div className="space-y-6">
                <div className="flex flex-col gap-2">
                    <h1 className="text-3xl font-bold tracking-tight">Flashcard Study</h1>
                    <p className="text-muted-foreground">
                        Choose your study focus: vocabulary words or kanji characters.
                    </p>
                </div>

                <StudyPanel className="max-w-4xl">
                    {studyOptions.map(({ href, icon: Icon, title, description, action }) => (
                        <StudySection
                            key={href}
                            className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8 md:p-6"
                        >
                            <div className="flex items-start gap-3">
                                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <div className="space-y-1">
                                    <h2 className="text-lg font-semibold">{title}</h2>
                                    <p className="text-sm text-muted-foreground">{description}</p>
                                </div>
                            </div>
                            <Button asChild className="w-full shrink-0 md:w-auto">
                                <Link href={href}>{action}</Link>
                            </Button>
                        </StudySection>
                    ))}
                </StudyPanel>
            </div>
        </SubscriptionGate>
    )
}
