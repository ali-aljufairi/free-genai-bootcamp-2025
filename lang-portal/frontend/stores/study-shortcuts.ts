import { useAuth } from "@clerk/nextjs"
import { usePathname } from "next/navigation"
import { useEffect } from "react"
import * as z from "zod"
import { studyOptions } from "@/components/study-session/constants"
import { readPreference, useStudyPreference, writePreference } from "./study-preferences"

export const shortcutLimit = 3
const activity = z.enum(studyOptions.map((option) => option.type))
const ids = z
  .array(activity)
  .max(studyOptions.length)
  .transform((values) => [...new Set(values)])
const pinnedIds = ids.transform((values) => values.slice(0, shortcutLimit))

export function useRecordStudyVisit() {
  const { userId } = useAuth()
  const path = usePathname()
  useEffect(() => {
    if (!userId) return
    const [, root, type, session] = path.split("/")
    if (root !== "study") return
    const current = studyOptions.find((option) => option.type === type && (!option.session || session))
    if (!current) return
    const recent = readPreference(userId, "recent", ids) ?? []
    if (recent[0] !== type)
      writePreference(userId, "recent", [type, ...recent.filter((value) => value !== type)])
  }, [path, userId])
}

export function useStudyShortcuts() {
  const [pinned, setPinned] = useStudyPreference("pinned", pinnedIds, [])
  const [history] = useStudyPreference("recent", ids, [])
  const recent = history.filter((id) => !pinned.includes(id)).slice(0, shortcutLimit)
  const full = pinned.length >= shortcutLimit
  function toggle(type: string) {
    if (pinned.includes(type)) return setPinned(pinned.filter((id) => id !== type))
    if (!full) return setPinned([...pinned, type])
  }
  return { pinned, recent, lastVisits: history.slice(0, shortcutLimit), full, toggle }
}
