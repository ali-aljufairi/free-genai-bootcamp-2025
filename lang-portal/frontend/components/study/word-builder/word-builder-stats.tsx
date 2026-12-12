"use client"

import { Check, Target, Clock } from "lucide-react"

interface WordBuilderStatsProps {
    wordsFormed: number
    totalAttempts: number
    timeRemaining: number
}

export function WordBuilderStats({ wordsFormed, totalAttempts, timeRemaining }: WordBuilderStatsProps) {
    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60)
        const secs = seconds % 60
        return `${mins}:${secs.toString().padStart(2, '0')}`
    }

    const stats = [
        { label: "Words formed", value: wordsFormed, icon: Check },
        { label: "Attempts", value: totalAttempts, icon: Target },
        { label: "Time left", value: formatTime(timeRemaining), icon: Clock },
    ]

    return (
        <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
            {stats.map(({ label, value, icon: Icon }) => (
                <div key={label} className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-1.5 text-muted-foreground">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="text-xs">{label}</span>
                    </div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
                </div>
            ))}
        </div>
    )
}
