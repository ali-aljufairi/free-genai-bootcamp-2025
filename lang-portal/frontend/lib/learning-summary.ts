import * as z from "zod"

const count = z.int().nonnegative()
export const learningSummary = z.object({
  activity: z
    .array(
      z
        .object({
          subject: z.enum([
            "flashcards",
            "kanji",
            "quiz",
            "reading",
            "clips",
            "chat",
            "word_builder",
            "speech",
            "companion",
          ]),
          sessions: z.int().positive(),
          answers: count,
          correct: count,
        })
        .refine((row) => row.correct <= row.answers),
    )
    .max(9),
  terms: z
    .array(
      z
        .object({
          subject: z.enum(["word", "kanji"]),
          term: z
            .string()
            .min(1)
            .max(64)
            .regex(/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ー・]+$/u),
          attempts: z.int().positive(),
          misses: z.int().min(2),
        })
        .refine((row) => row.misses <= row.attempts)
        .nullable()
        .catch(null),
    )
    .max(5)
    .transform((rows) => rows.filter((row) => row !== null)),
})

export type LearningSummary = z.infer<typeof learningSummary>
