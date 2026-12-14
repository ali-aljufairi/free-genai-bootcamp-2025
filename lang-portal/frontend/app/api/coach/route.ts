import { coachReply, coachRequest } from "@/lib/server/coach"
import { generationLimit } from "@/lib/server/generation-limit"
import { readJson } from "@/lib/server/request-body"
import { studyAccess } from "@/lib/server/study-access"
import type { CoachEvent } from "@/lib/coach"

export const maxDuration = 45
const reserve = generationLimit()

export async function POST(req: Request) {
  const session = await studyAccess(req)
  if (session instanceof Response) return session
  const body = await readJson(req, 96 * 1024)
  if (body instanceof Response) return body
  const parsed = coachRequest.safeParse(body)
  if (!parsed.success) return Response.json({ error: "Invalid tutor request" }, { status: 400 })
  const key = process.env.OPENAI_API_KEY?.trim()
  if (!key) return Response.json({ error: "Mochi is unavailable" }, { status: 503 })
  if (req.signal.aborted) return new Response(null, { status: 499 })
  const release = reserve(session.userId)
  if (!release) return Response.json({ error: "Please wait before asking again" }, { status: 429 })
  const stop = new AbortController()
  const signal = AbortSignal.any([req.signal, stop.signal, AbortSignal.timeout(38_000)])
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder()
      const send = (event: CoachEvent) => {
        if (!stop.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"))
      }
      try {
        await coachReply(parsed.data, session.token, key, signal, send)
      } catch {
        if (!req.signal.aborted)
          send({
            type: "error",
            text: signal.aborted
              ? "That took too long. Try a shorter question."
              : "Mochi couldn’t finish that reply. Try again.",
          })
      } finally {
        release()
        if (!stop.signal.aborted) controller.close()
      }
    },
    cancel() {
      stop.abort()
    },
  })
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  })
}
