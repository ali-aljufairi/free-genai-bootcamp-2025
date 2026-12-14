"use client"

import { useSyncExternalStore } from "react"

const subscribe = () => () => {}
const apple = { search: "⌘K", mochi: "⌘⇧M" }
const other = { search: "Ctrl+K", mochi: "Ctrl+Shift+M" }

function platformShortcuts() {
  const { userAgentData } = navigator as Navigator & { userAgentData?: { platform?: string } }
  return /mac|iphone|ipad|ipod/i.test(userAgentData?.platform || navigator.platform) ? apple : other
}

export function useKeyboardShortcuts() {
  return useSyncExternalStore(subscribe, platformShortcuts, () => other)
}
