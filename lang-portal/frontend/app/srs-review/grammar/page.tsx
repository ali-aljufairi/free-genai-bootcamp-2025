"use client"

import { useEffect } from "react"
import { GrammarQuiz } from "@/components/study/grammar-quiz"
import { SubscriptionGate } from "@/components/subscription/subscription-gate"
import { useGrammarStore } from "@/stores/grammar-store"
import { SessionHeader } from "../_components/session-header"

export default function GrammarSRSReviewPage() {
    const { setUseSRS } = useGrammarStore()

    // Automatically enable SRS mode when this page loads
    useEffect(() => {
        setUseSRS(true)
    }, [setUseSRS])

    return (
        <SubscriptionGate feature="Grammar SRS Review">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
                <SessionHeader title="Grammar" />
                <GrammarQuiz />
            </div>
        </SubscriptionGate>
    )
}
