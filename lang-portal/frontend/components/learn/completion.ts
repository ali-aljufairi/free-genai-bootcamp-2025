"use client"

import { useAuth } from "@clerk/nextjs"
import { useSyncExternalStore } from "react"
import { getLesson } from "@/lib/intro-lessons"

const pending = "sorami:intro:signup"
const key = (userId: string) => "sorami:intro:last:" + userId

export function recordLesson(slug: string, userId: string | null | undefined) {
  try {
    if (userId) localStorage.setItem(key(userId), slug)
    else sessionStorage.setItem(pending, slug)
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
  return () => window.removeEventListener("storage", change)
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
