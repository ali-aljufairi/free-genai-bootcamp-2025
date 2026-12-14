import * as z from "zod"
import { useStudyPreference } from "./study-preferences"

const schema = z.object({
  jlpt_level: z.number().int().min(1).max(5),
  time_limit: z.number().refine((seconds) => [180, 300, 600].includes(seconds)),
  show_hints: z.boolean(),
  auto_validate: z.boolean(),
  auto_clear_on_success: z.boolean(),
})

export function useWordBuilderStore(level = 5) {
  const [preferences, setPreferences] = useStudyPreference("word-builder", schema, {
    jlpt_level: level,
    time_limit: 300,
    show_hints: true,
    auto_validate: true,
    auto_clear_on_success: true,
  })
  return { preferences, setPreferences }
}
