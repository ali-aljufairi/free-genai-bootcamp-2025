"use client"

import { Button } from "@/components/ui/button"
import { Settings, Clock } from "lucide-react"

interface FlashcardProgressProps {
    currentIndex: number
    totalCards: number
    score: number
    timeRemaining?: number
    timerDuration?: number
    onShowSettings: () => void
    isMobile?: boolean
    label?: string // Optional label (default: "Word")
}

export function FlashcardProgress({
    currentIndex,
    totalCards,
    score,
    timeRemaining,
    timerDuration,
    onShowSettings,
    isMobile = false,
    label = "Word"
}: FlashcardProgressProps) {
    const progressText = `${label} ${currentIndex + 1} of ${totalCards}`
    const progressPercentage = ((currentIndex + 1) / totalCards) * 100

    if (isMobile) {
        return (
            <div className="border-b border-border px-4 py-3">
                <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs text-muted-foreground tabular-nums">
                        {progressText}
                    </span>
                    <div className="flex items-center gap-3">
                        {timerDuration && timeRemaining !== undefined && (
                            <div className="flex items-center gap-1 text-muted-foreground">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                <span className="text-xs tabular-nums">{timeRemaining}s</span>
                            </div>
                        )}
                        <span className="text-xs font-medium tabular-nums text-foreground">{score} / {totalCards}</span>
                    </div>
                </div>
                <div className="h-0.5 w-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={totalCards} aria-valuenow={currentIndex + 1}>
                    <div
                        className="h-full bg-primary transition-[width] duration-300"
                        style={{ width: `${progressPercentage}%` }}
                    />
                </div>
            </div>
        )
    }

    // Desktop: one header row with a hairline progress line along its bottom edge.
    return (
        <div className="border-b border-border">
            <div className="flex h-12 items-center justify-between gap-4 px-4 md:px-6">
                <span className="text-sm text-muted-foreground tabular-nums">{progressText}</span>
                <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    {timerDuration && timeRemaining !== undefined && (
                        <div className="flex items-center gap-1 tabular-nums">
                            <Clock className="h-4 w-4" aria-hidden="true" />
                            <span>{timeRemaining}s</span>
                        </div>
                    )}
                    <span className="tabular-nums">Score: {score}/{totalCards}</span>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onShowSettings}
                        className="h-8 gap-2 rounded-xs px-2"
                    >
                        <Settings className="h-4 w-4" aria-hidden="true" />
                        Settings
                    </Button>
                </div>
            </div>
            <div className="h-0.5 w-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={totalCards} aria-valuenow={currentIndex + 1}>
                <div
                    className="h-full bg-primary transition-[width] duration-300"
                    style={{ width: `${progressPercentage}%` }}
                />
            </div>
        </div>
    )
}
