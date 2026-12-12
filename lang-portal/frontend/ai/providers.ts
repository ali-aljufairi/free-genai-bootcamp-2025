import "server-only"
import { createGroq, type GroqProviderOptions } from "@ai-sdk/groq"
import type { TutorModel } from "./config"

const presets = {
  balanced: { model: "openai/gpt-oss-120b", reasoningEffort: "medium" },
  fast: { model: "openai/gpt-oss-20b", reasoningEffort: "low" },
  reasoning: { model: "openai/gpt-oss-120b", reasoningEffort: "high" },
} as const satisfies Record<
  TutorModel,
  { model: string; reasoningEffort: GroqProviderOptions["reasoningEffort"] }
>

export function tutorModel(choice: TutorModel) {
  const apiKey = process.env.GROQ_API_KEY?.trim()
  if (!apiKey) throw new Error("AI service not configured")

  const { model, reasoningEffort } = presets[choice]
  const groq = createGroq({ apiKey })
  return {
    model: groq(model),
    providerOptions: { groq: { reasoningEffort } },
  }
}
