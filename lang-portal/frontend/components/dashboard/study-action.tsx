import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"

interface StudyActionProps {
  target: { href: string; sessionType?: string } | null
  className: string
  children: ReactNode
}

export function StudyAction({ target, className, children }: StudyActionProps) {
  const router = useRouter()
  if (!target) return <div className={className}>{children}</div>
  if (!target.sessionType) {
    return (
      <Link className={className} href={target.href}>
        {children}
      </Link>
    )
  }

  const prefix = target.sessionType === "companion-study" ? "companion" : target.sessionType
  return (
    <button
      type="button"
      className={className}
      onClick={() => router.push(`${target.href}/${prefix}-${crypto.randomUUID()}`)}
    >
      {children}
    </button>
  )
}
