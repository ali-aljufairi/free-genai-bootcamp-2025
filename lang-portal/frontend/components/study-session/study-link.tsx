"use client"

import { useRef, useState, useTransition, type ComponentProps, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { newStudySessionPath } from "@/lib/study-session-path"

export function canPrefetchStudy() {
  if (typeof navigator === "undefined" || !("connection" in navigator)) return true
  const network = navigator.connection as { saveData?: boolean; effectiveType?: string } | undefined
  return !network?.saveData && !network?.effectiveType?.endsWith("2g")
}

// The study pages render their learner data through the account-scoped query
// client. Warming the route never starts a quiz or sends a practice answer.
export function StudyLink({
  eager = false,
  onIntent,
  ...props
}: ComponentProps<typeof Link> & { eager?: boolean; onIntent?: () => void }) {
  const [intent, setIntent] = useState(false)
  function warm() {
    if (!canPrefetchStudy()) return
    setIntent(true)
    onIntent?.()
  }
  return (
    <Link
      {...props}
      prefetch={props.prefetch !== false && (eager || intent) && canPrefetchStudy()}
      onNavigate={(event) => {
        if (canPrefetchStudy()) onIntent?.()
        props.onNavigate?.(event)
      }}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch" && window.matchMedia("(any-hover: hover)").matches) warm()
      }}
      onFocus={warm}
      onTouchStart={warm}
    />
  )
}

export function SessionButton({
  type,
  onNavigate,
  children,
  ...props
}: Omit<ComponentProps<"button">, "type" | "onClick"> & {
  type: string
  onNavigate?: () => void
  children: ReactNode
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const prepared = useRef<{ type: string; path: string } | null>(null)
  function prepare() {
    if (prepared.current?.type === type || !canPrefetchStudy()) return
    const path = newStudySessionPath(type)
    prepared.current = { type, path }
    router.prefetch(path)
  }
  function launch() {
    if (pending) return
    const path = prepared.current?.type === type ? prepared.current.path : newStudySessionPath(type)
    prepared.current = null
    onNavigate?.()
    startTransition(() => router.push(path))
  }
  return (
    <button
      {...props}
      type="button"
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onFocus={prepare}
      onPointerEnter={prepare}
      onTouchStart={prepare}
      onClick={launch}
    >
      {children}
      {pending && (
        <span className="sr-only" role="status">
          Opening activity…
        </span>
      )}
    </button>
  )
}
