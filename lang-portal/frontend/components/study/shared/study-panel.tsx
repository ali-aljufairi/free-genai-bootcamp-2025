import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * One container per study screen. Content is divided into sections with
 * hairline borders instead of stacking separate cards.
 */
export function StudyPanel({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cn("rounded-lg border border-border bg-card text-card-foreground", className)}
            {...props}
        />
    )
}

/** A hairline-separated section inside a StudyPanel. */
export function StudySection({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
    return (
        <section
            className={cn("border-b border-border p-4 last:border-b-0 md:p-6", className)}
            {...props}
        />
    )
}
