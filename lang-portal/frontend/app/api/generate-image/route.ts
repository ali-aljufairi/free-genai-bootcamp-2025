import { generationLimit } from "@/lib/server/generation-limit"
import { generatePracticeImage } from "@/lib/server/practice-image"
import { readJson } from "@/lib/server/request-body"
import { studyAccess } from "@/lib/server/study-access"
import { z } from "zod"

export const maxDuration = 30

const imageRequest = z.strictObject({ text: z.string().trim().min(1).max(32_000) })
const reserveGeneration = generationLimit()

export async function POST(req: Request) {
  const session = await studyAccess(req)
  if (session instanceof Response) return session
  if (req.signal.aborted) return new Response(null, { status: 499 })

  const body = await readJson(req)
  if (req.signal.aborted) return new Response(null, { status: 499 })
  if (body instanceof Response) return body
  const parsed = imageRequest.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: "Invalid image text" }, { status: 400 })
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) {
    return Response.json({ error: "Image generation is not configured" }, { status: 503 })
  }
  const release = reserveGeneration(session.userId)
  if (!release) {
    return Response.json({ error: "Image generation limit reached" }, { status: 429 })
  }

  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(27_000)])
  try {
    const image = await generatePracticeImage(apiKey, parsed.data.text, signal)
    signal.throwIfAborted()
    return Response.json(image, { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    if (req.signal.aborted) return new Response(null, { status: 499 })
    return Response.json({ error: "Failed to generate image" }, { status: signal.aborted ? 504 : 500 })
  } finally {
    release()
  }
}
