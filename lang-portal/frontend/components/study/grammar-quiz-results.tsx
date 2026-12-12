"use client"

import { Button } from "@/components/ui/button"
import type { GrammarResult } from "@/types/api"
import { StudyPanel, StudySection } from "./shared/study-panel"

export interface GrammarQuizReviewItem {
    questionId: number
    questionNumber: number
    questionText: string
    passage?: string | null
    selectedAnswerIndex: number
    selectedAnswerText: string
    correctAnswerIndex: number
    correctAnswerText: string
    explanation?: string | null
    isCorrect: boolean
}

interface GrammarQuizResultsProps {
    results: GrammarResult
    reviewItems: GrammarQuizReviewItem[]
    onStudyAgain: () => void
    onNewConfiguration: () => void
    isLoading: boolean
    isMobile: boolean
    isSubmitting?: boolean
}

export function GrammarQuizResults({
    results,
    reviewItems,
    onStudyAgain,
    onNewConfiguration,
    isLoading,
    isMobile,
    isSubmitting = false
}: GrammarQuizResultsProps) {
    return (
        <StudyPanel className="flex flex-col">
            <StudySection className={isMobile ? "p-4" : "p-6 md:p-8"}>
                <div className={`flex ${isMobile ? "flex-col" : "flex-col md:flex-row md:items-end md:justify-between"} gap-4`}>
                    <div className="space-y-1">
                        <p className="text-sm text-muted-foreground">Session Complete</p>
                        <p className={`${isMobile ? "text-3xl" : "text-5xl"} font-semibold tabular-nums`}>
                            {results.correct_count}/{results.total}
                        </p>
                        <p className="text-sm tabular-nums text-muted-foreground">
                            {Math.round(results.percentage)}% correct
                        </p>
                        {isSubmitting && (
                            <p className="text-sm text-muted-foreground">Saving results...</p>
                        )}
                    </div>

                    <div className={`grid gap-2 ${isMobile ? "grid-cols-1" : "grid-cols-2"} md:w-auto`}>
                        <Button
                            onClick={onStudyAgain}
                            className="h-10 w-full"
                            disabled={isLoading}
                        >
                            {isLoading ? "Loading..." : "Study Again"}
                        </Button>
                        <Button
                            onClick={onNewConfiguration}
                            variant="outline"
                            className="h-10 w-full"
                        >
                            New Configuration
                        </Button>
                    </div>
                </div>
            </StudySection>

            <StudySection className={isMobile ? "p-4" : "p-6 md:p-8"}>
                <h3 className="text-sm font-medium">Answer review</h3>
                <div className="mt-3 divide-y divide-border">
                    {reviewItems.map((item) => (
                        <article key={item.questionNumber} className="space-y-3 py-4 first:pt-0 last:pb-0">
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-xs text-muted-foreground">
                                    Question {item.questionNumber}
                                </p>
                                <span className={`text-xs font-medium ${item.isCorrect ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}`}>
                                    {item.isCorrect ? "Correct" : "Incorrect"}
                                </span>
                            </div>

                            {item.passage && (
                                <div
                                    lang="ja"
                                    className="max-h-52 overflow-y-auto border-y border-border py-3 text-sm leading-[1.9] tracking-wide"
                                    dangerouslySetInnerHTML={{ __html: item.passage }}
                                />
                            )}

                            <div
                                lang="ja"
                                className={`${isMobile ? "text-base" : "text-lg"} font-medium leading-relaxed`}
                                dangerouslySetInnerHTML={{ __html: item.questionText }}
                            />

                            <div className={`grid border-y border-border ${isMobile ? "grid-cols-1" : "grid-cols-2"}`}>
                                <div className={`space-y-1 py-2 ${isMobile ? "" : "pr-4"}`}>
                                    <p className="text-xs text-muted-foreground">Your answer</p>
                                    <div
                                        className="text-sm"
                                        dangerouslySetInnerHTML={{ __html: item.selectedAnswerText }}
                                    />
                                </div>
                                <div className={`space-y-1 py-2 ${isMobile ? "" : "border-l border-border pl-4"}`}>
                                    <p className="text-xs text-muted-foreground">Correct answer</p>
                                    <div
                                        className="text-sm"
                                        dangerouslySetInnerHTML={{ __html: item.correctAnswerText }}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <p className="text-xs text-muted-foreground">Explanation</p>
                                <div
                                    className="text-sm leading-relaxed"
                                    dangerouslySetInnerHTML={{ __html: item.explanation || "No explanation available." }}
                                />
                            </div>
                        </article>
                    ))}
                </div>
            </StudySection>
        </StudyPanel>
    )
}
