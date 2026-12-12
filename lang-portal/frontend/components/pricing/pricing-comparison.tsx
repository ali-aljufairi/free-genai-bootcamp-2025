"use client"

import { Check, Minus } from "lucide-react"
import { cn } from "@/lib/utils"

interface Feature {
    name: string
    basic: boolean | string
    pro: boolean | string
    highlight?: boolean
}

const features: Feature[] = [
    { name: "Core Japanese Learning Tools", basic: true, pro: true },
    { name: "Vocabulary Flashcards", basic: true, pro: true },
    { name: "Kanji Practice", basic: true, pro: true },
    { name: "Grammar Quizzes", basic: true, pro: true },
    { name: "Word Builder Game", basic: true, pro: true },
    { name: "Writing Practice", basic: true, pro: true },
    { name: "Sentence Constructor (AI Chat)", basic: true, pro: true },
    { name: "Speech to Image Learning", basic: true, pro: true },
    { name: "Learning Resources (AI Agent)", basic: true, pro: true },
    { name: "AI Companion Sessions", basic: "10 sessions/month", pro: "Unlimited", highlight: true },
    { name: "Feature Request Priority", basic: false, pro: true, highlight: true },
    { name: "Advanced Analytics", basic: true, pro: true },
    { name: "Progress Tracking", basic: true, pro: true },
]

function FeatureValue({ value, pro }: { value: boolean | string; pro?: boolean }) {
    if (typeof value === "string") {
        return <span className={cn("text-sm", pro ? "font-medium text-foreground" : "text-muted-foreground")}>{value}</span>
    }
    if (value) {
        return <Check className="mx-auto h-4 w-4 text-foreground" aria-label="Included" />
    }
    return <Minus className="mx-auto h-4 w-4 text-muted-foreground" aria-label="Not included" />
}

export function PricingComparison() {
    return (
        <section className="rounded-sm border border-border bg-card text-card-foreground">
            <header className="grid grid-cols-[1fr_auto_auto] items-end gap-x-6 border-b border-border px-4 py-4 md:px-6">
                <h2 className="text-sm font-medium text-muted-foreground">Features</h2>
                <div className="min-w-[96px] text-right">
                    <p className="text-sm font-medium">Basic</p>
                    <p className="text-lg font-semibold tabular-nums">$10<span className="text-xs font-normal text-muted-foreground"> /mo</span></p>
                </div>
                <div className="min-w-[96px] text-right">
                    <p className="text-sm font-medium">Pro</p>
                    <p className="text-lg font-semibold tabular-nums">$25<span className="text-xs font-normal text-muted-foreground"> /mo</span></p>
                </div>
            </header>

            <ul>
                {features.map((feature) => (
                    <li
                        key={feature.name}
                        className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 border-b border-border px-4 py-3 last:border-b-0 md:px-6"
                    >
                        <span className="text-sm">{feature.name}</span>
                        <div className="min-w-[96px] text-right">
                            <FeatureValue value={feature.basic} />
                        </div>
                        <div className="min-w-[96px] text-right">
                            <FeatureValue value={feature.pro} pro />
                        </div>
                    </li>
                ))}
            </ul>

            <footer className="border-t border-border px-4 py-4 text-sm text-muted-foreground md:px-6">
                Pro includes everything in Basic, plus unlimited AI companion sessions and priority feature requests.
            </footer>
        </section>
    )
}
