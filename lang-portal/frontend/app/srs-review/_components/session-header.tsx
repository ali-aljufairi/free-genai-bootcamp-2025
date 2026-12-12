import Link from "next/link"
import { ChevronLeft } from "lucide-react"

interface SessionHeaderProps {
    title: string
}

/**
 * Compact top bar for a focused review session: a back link to the SRS hub
 * and the session title on one hairline. No subtitle or banner.
 */
export function SessionHeader({ title }: SessionHeaderProps) {
    return (
        <header className="flex items-center gap-3 border-b border-border pb-3">
            <Link
                href="/srs-review"
                className="inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                SRS Review
            </Link>
            <span aria-hidden="true" className="text-muted-foreground/60">
                /
            </span>
            <h1 className="min-w-0 truncate text-base font-medium text-foreground">{title}</h1>
        </header>
    )
}
