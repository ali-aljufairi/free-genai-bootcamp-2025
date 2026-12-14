import { generateObject } from "ai"
import { z } from "zod"
import { tutorModel } from "@/ai/providers"
import { generationLimit } from "@/lib/server/generation-limit"
import { readJson } from "@/lib/server/request-body"
import { studyAccess } from "@/lib/server/study-access"

export const maxDuration = 60

const reserveQuiz = generationLimit()
const settings = z.strictObject({
  level: z.int().min(1).max(5),
  num_questions: z.literal([3, 5, 10, 15, 20]),
})
const text = z.string().trim().min(1)
const question = z.object({
  grammar_point: text,
  question: text,
  choices: z.array(z.object({ text, is_correct: z.boolean() })).length(4),
  explanation: text,
})

export async function POST(request: Request) {
  const session = await studyAccess(request)
  if (session instanceof Response) return session
  const body = await readJson(request, 1024)
  if (body instanceof Response) return body
  const config = settings.safeParse(body)
  if (!config.success) return Response.json({ error: "Invalid quiz settings" }, { status: 400 })
  if (!process.env.GROQ_API_KEY?.trim())
    return Response.json({ error: "Quiz generation is unavailable" }, { status: 503 })
  const release = reserveQuiz(session.userId)
  if (!release) return Response.json({ error: "Try again in a minute" }, { status: 429 })

  const { level, num_questions: count } = config.data
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(55_000)])
  try {
    const { object } = await generateObject({
      ...tutorModel("fast"),
      maxRetries: 0,
      abortSignal: signal,
      maxOutputTokens: 2048 + count * 460,
      schema: z.object({ questions: z.array(question).length(count) }),
      prompt: `Create ${count} different JLPT N${level} Japanese grammar questions. Each question is a natural Japanese sentence with one blank. Give four distinct Japanese choices in varied order, exactly one correct. Name the grammar point and briefly explain in English why that answer fits. Do not reveal the answer in the question.`,
    })
    if (
      new Set(object.questions.map((q) => q.question)).size !== count ||
      object.questions.some(
        (q) =>
          q.choices.filter((c) => c.is_correct).length !== 1 ||
          new Set(q.choices.map((c) => c.text)).size !== 4,
      )
    ) {
      return Response.json({ error: "The quiz has ambiguous questions" }, { status: 502 })
    }
    const name = "N" + level
    return Response.json(
      { level: name, num_questions: count, quiz: { level: name, questions: object.questions } },
      { headers: { "Cache-Control": "private, no-store" } },
    )
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 })
    return Response.json({ error: "Quiz generation failed" }, { status: signal.aborted ? 504 : 502 })
  } finally {
    release()
  }
}
