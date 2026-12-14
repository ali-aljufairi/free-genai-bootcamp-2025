import { SessionButton, StudyLink } from "@/components/study-session/study-link"
import type { ReactNode } from "react"

interface StudyActionProps {
  target: { href: string; sessionType?: string } | null
  className: string
  children: ReactNode
}

export function StudyAction({ target, className, children }: StudyActionProps) {
  if (!target) return <div className={className}>{children}</div>
  if (!target.sessionType) {
    return (
      <StudyLink className={className} href={target.href}>
        {children}
      </StudyLink>
    )
  }

  return (
    <SessionButton type={target.sessionType} className={className}>
      {children}
    </SessionButton>
  )
}
