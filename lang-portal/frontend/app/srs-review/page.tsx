"use client"

import { useRouter } from "next/navigation"
import { ArrowRight } from "lucide-react"

const REVIEW_MODES = [
    {
        key: "grammar",
        title: "Grammar review",
        description: "Grammar questions that are due for spaced repetition practice",
        href: "/srs-review/grammar",
    },
    {
        key: "vocabulary",
        title: "Vocabulary review",
        description: "Vocabulary words that are due for spaced repetition practice",
        href: "/srs-review/vocabulary",
    },
] as const

export default function SRSReviewPage() {
    const router = useRouter()

    return (
        <div className="mx-auto w-full max-w-3xl space-y-6">
            <header>
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">SRS Review</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Review items that are due for spaced repetition practice
                </p>
            </header>

            <section className="glass-card overflow-hidden rounded-lg border border-border">
                <div className="border-b border-border px-6 py-3">
                    <h2 className="text-sm font-medium text-foreground">Choose a review</h2>
                </div>

                <ul className="divide-y divide-border">
                    {REVIEW_MODES.map((mode) => (
                        <li key={mode.key}>
                            <button
                                type="button"
                                onClick={() => router.push(mode.href)}
                                className="group flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                            >
                                <span className="min-w-0">
                                    <span className="block text-base font-medium text-foreground">
                                        {mode.title}
                                    </span>
                                    <span className="mt-0.5 block text-sm text-muted-foreground">
                                        {mode.description}
                                    </span>
                                </span>
                                <ArrowRight
                                    aria-hidden="true"
                                    className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                                />
                            </button>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    )
}
