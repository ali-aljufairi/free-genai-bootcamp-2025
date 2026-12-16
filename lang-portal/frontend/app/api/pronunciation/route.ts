import { createHash } from "node:crypto"
import { z } from "zod"
import { generationLimit } from "@/lib/server/generation-limit"
import { pronounce, voiceConfig } from "@/lib/server/pronunciation"
import { readJson } from "@/lib/server/request-body"
import { studyAccess } from "@/lib/server/study-access"

const request = z.strictObject({
  text: z
    .string()
    .trim()
    .max(100)
    .regex(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u),
})
const reserve = generationLimit()
const clips = new Map<string, { expires: number; audio: Buffer<ArrayBuffer> }>()

const lifetime = 5 * 60_000

function expireRecordings() {
  const now = Date.now()
  for (const [id, clip] of clips) if (clip.expires <= now) clips.delete(id)
}

function recording(audio: Buffer<ArrayBuffer>, cache: "hit" | "miss") {
  return new Response(audio, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "audio/wav",
      "Server-Timing": "pronunciation;desc=" + cache,
    },
  })
}

export async function POST(req: Request) {
  const session = await studyAccess(req)
  if (session instanceof Response) return session
  const config = voiceConfig()
  if (!config) return new Response(null, { status: 503 })
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    return new Response(null, { status: 415 })
  const body = await readJson(req, 1024)
  if (body instanceof Response) return body
  const parsed = request.safeParse(body)
  if (!parsed.success) return new Response(null, { status: 400 })
  if (req.signal.aborted) return new Response(null, { status: 499 })

  const { text } = parsed.data
  const key = createHash("sha256")
    .update(JSON.stringify([session.userId, config.instructions, text]))
    .digest("hex")
  expireRecordings()
  const cached = clips.get(key)
  if (cached) return recording(cached.audio, "hit")
  const release = reserve(session.userId)
  if (!release) return new Response(null, { status: 429 })
  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(6000)])
  try {
    const audio = await pronounce(config, text, signal)
    signal.throwIfAborted()
    if (clips.size >= 32) clips.delete(clips.keys().next().value!)
    clips.set(key, { expires: Date.now() + lifetime, audio })
    setTimeout(expireRecordings, lifetime).unref()
    return recording(audio, "miss")
  } catch {
    return new Response(null, { status: req.signal.aborted ? 499 : signal.aborted ? 504 : 502 })
  } finally {
    release()
  }
}
