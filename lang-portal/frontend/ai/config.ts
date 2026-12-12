import type { SystemPromptID } from "./prompts"

export const availableModels = [
  { id: "balanced", label: "Balanced" },
  { id: "fast", label: "Fast" },
  { id: "reasoning", label: "Deep reasoning" },
] as const

export type TutorModel = (typeof availableModels)[number]["id"]
export const defaultModel: TutorModel = "balanced"

export interface PromptConfig {
  id: SystemPromptID
  label: string
}

export const availablePrompts: PromptConfig[] = [
  {
    id: "Grammar-Explainer",
    label: "Grammar Explainer",
  },
  {
    id: "sentence-construction",
    label: "Sentence Constructor",
  },
  {
    id: "japanese-only",
    label: "Japanese Only",
  },
  {
    id: "grammar-focus",
    label: "Grammar Focus",
  },
  {
    id: "conversation-partner",
    label: "Conversation Partner",
  },
  {
    id: "speech-analysis-japanese",
    label: "Speech Analysis (Japanese)",
  },
  {
    id: "vocabulary-builder",
    label: "Vocabulary Builder",
  },
]

export const defaultPrompt: SystemPromptID = "Grammar-Explainer"
