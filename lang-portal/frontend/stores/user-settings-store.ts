import { create } from "zustand"
import { persist } from "zustand/middleware"

interface UserSettingsState {
  currentJlptLevel: number
  textHighlightAssistantEnabled: boolean
  setFromProfile: (level: number | null | undefined) => void
  setFromSettings: (level: number) => void
  setTextHighlightAssistantEnabled: (enabled: boolean) => void
}

export const useUserSettingsStore = create<UserSettingsState>()(
  persist(
    (set) => ({
      currentJlptLevel: 5,
      textHighlightAssistantEnabled: true,
      setFromProfile: (level) => {
        if (level == null) return
        set({ currentJlptLevel: level })
      },
      setFromSettings: (level) => {
        set({ currentJlptLevel: level })
      },
      setTextHighlightAssistantEnabled: (enabled) => {
        set({ textHighlightAssistantEnabled: enabled })
      },
    }),
    {
      name: "user-settings-store",
      version: 2,
    }
  )
)
