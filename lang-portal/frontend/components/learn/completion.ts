"use client"

import { useAuth } from "@clerk/nextjs"
import { useSyncExternalStore } from "react"
import { getLesson } from "@/lib/intro-lessons"

const pending = "sorami:intro:signup"
const changed = "sorami:intro:completed"
const key = (userId: string) => "sorami:intro:last:" + userId

export const localCompletionLabel = "Last completed on this device"

export function recordLesson(slug: string, userId: string | null | undefined) {
  try {
    if (userId) {
      localStorage.setItem(key(userId), slug)
      window.dispatchEvent(new Event(changed))
    } else {
      sessionStorage.setItem(pending, slug)
    }
  } catch {}
}

export function finishSignup(slug: string, userId: string) {
  try {
    if (sessionStorage.getItem(pending) !== slug) return
    sessionStorage.removeItem(pending)
    recordLesson(slug, userId)
  } catch {}
}

function subscribe(change: () => void) {
  window.addEventListener("storage", change)
  window.addEventListener(changed, change)
  return () => {
    window.removeEventListener("storage", change)
    window.removeEventListener(changed, change)
  }
}

export function useLastIntroduction() {
  const { userId } = useAuth()
  return useSyncExternalStore(
    subscribe,
    () => {
      try {
        return userId ? getLesson(localStorage.getItem(key(userId)) ?? "") : undefined
      } catch {
        return undefined
      }
    },
    () => undefined,
  )
}
