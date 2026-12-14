"use client"

import { useRef, useState, type ComponentProps, type ReactNode } from "react"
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
export function StudyLink({ eager = false, ...props }: ComponentProps<typeof Link> & { eager?: boolean }) {
  const [intent, setIntent] = useState(false)
  function warm() {
    setIntent(true)
  }
  return (
    <Link
      {...props}
      prefetch={(eager || intent) && canPrefetchStudy()}
      onPointerEnter={warm}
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
  const prepared = useRef<{ type: string; path: string } | null>(null)
  function prepare() {
    if (prepared.current?.type === type || !canPrefetchStudy()) return
    const path = newStudySessionPath(type)
    prepared.current = { type, path }
    router.prefetch(path)
  }
  function launch() {
    const path = prepared.current?.type === type ? prepared.current.path : newStudySessionPath(type)
    prepared.current = null
    onNavigate?.()
    router.push(path)
  }
  return (
    <button
      {...props}
      type="button"
      onFocus={prepare}
      onPointerEnter={prepare}
      onTouchStart={prepare}
      onClick={launch}
    >
      {children}
    </button>
  )
}
