"use client"

import { useEffect } from "react"
import { WordsFlashcard } from "@/components/study/words-flashcard"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"
import { useWordFlashcardStore } from "@/stores/word-flashcard-store"
import { SessionHeader } from "../_components/session-header"

export default function VocabularySRSReviewPage() {
    const { setUseSRS } = useWordFlashcardStore()

    // Automatically enable SRS mode when this page loads
    useEffect(() => {
        setUseSRS(true)
        // Cleanup: disable SRS mode when leaving the page
        return () => {
            setUseSRS(false)
        }
    }, [setUseSRS])

    return (
        <SubscriptionGate feature="Vocabulary SRS Review">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
                <SessionHeader title="Vocabulary" />
                <WordsFlashcard />
            </div>
        </SubscriptionGate>
    )
}
