import { useLayoutEffect, useRef, useState } from "react"
import { Clock3 } from "lucide-react"

export function SettingsTimer({ target, paused }: { target: number; paused: boolean }) {
  const previousElapsed = useRef(0)
  const [elapsed, setElapsed] = useState(0)

  useLayoutEffect(() => {
    const saved = previousElapsed.current
    setElapsed(saved)
    if (paused) return

    const start = performance.now()
    const interval = target
      ? window.setInterval(() => setElapsed(saved + performance.now() - start), 100)
      : undefined

    return () => {
      previousElapsed.current = saved + performance.now() - start
      window.clearInterval(interval)
    }
  }, [paused, target])

  if (!target) return null

  const remaining = Math.max(0, Math.ceil(target - elapsed / 1000))
  return (
    <span
      role="timer"
      aria-label="Question time remaining"
      className="shrink-0 inline-flex items-center gap-1 text-sm font-medium tabular-nums text-muted-foreground"
    >
      <Clock3 aria-hidden className="size-4" />
      {paused && <span className="sr-only">Paused, </span>}
      {remaining ? `${remaining}s` : "Overtime"}
    </span>
  )
}
