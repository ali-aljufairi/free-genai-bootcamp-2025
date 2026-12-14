"use client"

import { usePathname } from "next/navigation"
import { useStudyShortcuts } from "@/stores/study-shortcuts"
import { StudyLink, SessionButton } from "./study-link"
import { studyOptions } from "./constants"
import styles from "./shortcuts.module.css"

const activities = new Map(studyOptions.map((option) => [option.type, option]))

type ActivityProps = {
  type: string
  label?: string
  shortcut?: boolean
  onNavigate?: () => void
}

export function ActivityLink({ type, label, shortcut, onNavigate }: ActivityProps) {
  const pathname = usePathname()
  const option = activities.get(type)
  if (!option) return null
  const href = "/study/" + type
  const current = pathname === href || pathname.startsWith(href + "/") ? "page" : undefined
  const content = (
    <>
      <option.icon size={18} strokeWidth={1.8} aria-hidden />
      <span>{label ?? option.title}</span>
    </>
  )
  if (option.session)
    return (
      <SessionButton
        type={type}
        data-activity={shortcut ? type : undefined}
        aria-current={current}
        onNavigate={onNavigate}
      >
        {content}
      </SessionButton>
    )
  return (
    <StudyLink
      data-activity={shortcut ? type : undefined}
      eager={!current}
      href={href}
      onClick={onNavigate}
      aria-current={current}
    >
      {content}
    </StudyLink>
  )
}

export function StudyShortcuts() {
  const { pinned, recent } = useStudyShortcuts()
  if (!pinned.length && !recent.length) return null
  return (
    <div className={styles.mobile}>
      {[
        { label: "Pinned", ids: pinned },
        { label: "Recent", ids: recent },
      ].map(
        ({ label, ids }) =>
          ids.length > 0 && (
            <div key={label} role="group" aria-label={label}>
              <div className={styles.label}>{label}</div>
              {ids.map((type) => (
                <ActivityLink key={type} type={type} shortcut />
              ))}
            </div>
          ),
      )}
    </div>
  )
}
