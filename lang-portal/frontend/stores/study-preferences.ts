import { useSyncExternalStore } from "react"
import { useAuth } from "@clerk/nextjs"
import { safeLocalStorageGetItem, safeLocalStorageSetItem } from "@/lib/safe-storage"
import type { ZodType } from "zod"

const inMemory = new Map<string, string>()
const changed = "sorami:study-preferences"

function key(userId: string, name: string) {
  return "sorami:study:v2:" + userId + ":" + name
}

function snapshot(userId: string | null | undefined, name: string) {
  if (!userId || typeof window === "undefined") return null
  const id = key(userId, name)
  return inMemory.get(id) ?? safeLocalStorageGetItem(id)
}

function parse<T>(value: string | null, schema: ZodType<T>): T | undefined {
  if (!value) return
  try {
    return schema.safeParse(JSON.parse(value)).data
  } catch {
    return
  }
}

export function readPreference<T>(userId: string, name: string, schema: ZodType<T>) {
  return parse(snapshot(userId, name), schema)
}

export function writePreference<T>(userId: string, name: string, data: T) {
  if (!userId || typeof window === "undefined") return false
  const id = key(userId, name)
  const encoded = JSON.stringify(data)
  const persisted = safeLocalStorageSetItem(id, encoded)
  if (persisted) inMemory.delete(id)
  else inMemory.set(id, encoded)
  window.dispatchEvent(new Event(changed))
  return persisted
}

function subscribe(update: () => void) {
  window.addEventListener("storage", update)
  window.addEventListener(changed, update)
  return () => {
    window.removeEventListener("storage", update)
    window.removeEventListener(changed, update)
  }
}

export function useStudyPreference<T>(name: string, schema: ZodType<T>, fallback: T, visitorKey?: string) {
  const { userId: account } = useAuth()
  const userId = account ?? visitorKey
  const raw = useSyncExternalStore(
    subscribe,
    () => snapshot(userId, name),
    () => null,
  )
  const value = parse(raw, schema) ?? fallback
  return [value, (data: T) => !!userId && writePreference(userId, name, data)] as const
}
