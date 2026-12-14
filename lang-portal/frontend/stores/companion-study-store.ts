import { create } from "zustand"
import { persist } from "zustand/middleware"

interface CompanionStudyPreferences {
  selectedAssistant: string

  showTranscription: boolean
  transcriptionLanguage: string
}

interface CompanionStudyStore extends CompanionStudyPreferences {
  setSelectedAssistant: (assistantId: string) => void
  setShowTranscription: (show: boolean) => void
  setTranscriptionLanguage: (language: string) => void

  resetToDefaults: () => void
}

const defaultPreferences: CompanionStudyPreferences = {
  selectedAssistant: "815decc2-cab8-4907-9472-cbd6f882f232",
  showTranscription: true,
  transcriptionLanguage: "ja",
}

export const useCompanionStudyStore = create<CompanionStudyStore>()(
  persist(
    (set) => ({
      ...defaultPreferences,

      setSelectedAssistant: (selectedAssistant) => set({ selectedAssistant }),
      setShowTranscription: (showTranscription) => set({ showTranscription }),
      setTranscriptionLanguage: (transcriptionLanguage) => set({ transcriptionLanguage }),

      resetToDefaults: () => set(defaultPreferences),
    }),
    {
      name: "companion-study-storage",
      version: 1,
    },
  ),
)
