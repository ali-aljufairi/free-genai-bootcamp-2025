import { cn } from "@/lib/utils"

interface SealProps {
  /** Glyph stamped in the seal. Defaults to 空 (sky). */
  glyph?: string
  className?: string
  /** Play the stamp-in animation on mount. */
  animate?: boolean
  delayMs?: number
}

/**
 * Sorami's mark: a vermilion hanko seal. Slightly rotated and rough-edged,
 * like ink pressed onto paper.
 */
export function Seal({ glyph = "空", className, animate = false, delayMs = 0 }: SealProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex aspect-square select-none items-center justify-center bg-primary font-display font-extrabold leading-none text-primary-foreground",
        animate ? "stamp" : "-rotate-6",
        className
      )}
      style={{
        ...(animate ? { ["--d" as string]: `${delayMs}ms` } : {}),
        // Uneven edges, the way a real seal never prints perfectly square
        clipPath:
          "polygon(2% 4%, 30% 1%, 62% 3%, 97% 0%, 99% 34%, 97% 68%, 100% 97%, 66% 99%, 35% 97%, 3% 100%, 0% 64%, 2% 30%)",
      }}
    >
      <span className="translate-y-[0.04em]">{glyph}</span>
    </span>
  )
}

/** The seal plus the wordmark, used in the navbar, sidebar, mobile header and footer. */
export function Wordmark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Seal className="h-7 w-7 text-[15px]" />
      {!compact && (
        <span className="flex items-baseline gap-1.5">
          <span className="font-display text-lg font-bold tracking-tight">Sorami</span>
          <span className="font-display text-xs text-muted-foreground">空見</span>
        </span>
      )}
    </span>
  )
}
