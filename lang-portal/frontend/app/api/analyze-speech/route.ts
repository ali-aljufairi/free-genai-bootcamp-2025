import { readJson } from "@/lib/server/request-body"
import { tutorModel } from "@/ai/providers"
import { systemPrompts } from "@/ai/prompts"
import { studyAccess } from "@/lib/server/study-access"
import { generateText } from "ai"
import { z } from "zod"

export const maxDuration = 30

const speech = z.object({ transcript: z.string().trim().min(1).max(32_000) })

export async function POST(req: Request) {
  const session = await studyAccess(req)
  if (session instanceof Response) return session

  const body = await readJson(req)
  if (body instanceof Response) return body
  const parsed = speech.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: "Invalid transcript", success: false }, { status: 400 })
  }

  try {
    const result = await generateText({
      ...tutorModel("balanced"),
      system: systemPrompts["speech-analysis-japanese"].replace("{transcript}", "ユーザーのメッセージ"),
      messages: [{ role: "user", content: parsed.data.transcript }],
    })
    return Response.json({ analysis: result.text, success: true })
  } catch {
    return Response.json({ error: "Failed to analyze speech", success: false }, { status: 500 })
  }
}
