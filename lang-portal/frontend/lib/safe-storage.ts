function logStorageWarning(message: string, error: unknown): void {
  if (process.env.NODE_ENV !== "development") return
  console.warn(message, error)
}

function getBrowserStorage(): Storage | null {
  if (typeof window === "undefined") return null

  try {
    return window.localStorage
  } catch (error) {
    logStorageWarning(`[Storage] localStorage is unavailable`, error)
    return null
  }
}

export function safeLocalStorageGetItem(key: string): string | null {
  const storage = getBrowserStorage()
  if (!storage) return null

  try {
    return storage.getItem(key)
  } catch (error) {
    logStorageWarning(`[Storage] Failed to read key "${key}" from localStorage`, error)
    return null
  }
}

export function safeLocalStorageSetItem(key: string, value: string): boolean {
  const storage = getBrowserStorage()
  if (!storage) return false

  try {
    storage.setItem(key, value)
    return true
  } catch (error) {
    logStorageWarning(`[Storage] Failed to write key "${key}" to localStorage`, error)
    return false
  }
}
