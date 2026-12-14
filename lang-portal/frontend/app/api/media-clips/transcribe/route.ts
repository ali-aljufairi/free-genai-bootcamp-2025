import { readBody } from "@/lib/server/request-body"
import { mediaClipUrl } from "@/lib/server/service-url"

const sampleRate = 16000
const bytesPerSecond = sampleRate * 2
const headers = { "Cache-Control": "private, no-store" }
const fail = (status: number) =>
  Response.json({ error: "Clip transcription unavailable" }, { status, headers })

// Raw s16le has no file metadata, alternate streams or unbounded compressed duration.
function wav(pcm: Buffer) {
  const h = Buffer.alloc(44)
  h.write("RIFF", 0)
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write("WAVEfmt ", 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(sampleRate, 24)
  h.writeUInt32LE(bytesPerSecond, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write("data", 36)
  h.writeUInt32LE(pcm.length, 40)
  return new Blob([new Uint8Array(h), new Uint8Array(pcm)], { type: "audio/wav" })
}

async function transcribe(request: Request, checkOnly: boolean) {
  if (request.headers.has("origin")) return fail(403)
  const token = request.headers.get("authorization") ?? ""
  if (!/^Bearer smc_[A-Za-z0-9_-]{43}$/.test(token)) return fail(401)
  const key = process.env.GROQ_API_KEY
  if (!key) return fail(503)
  let audio: Buffer | undefined
  if (!checkOnly) {
    if (request.headers.get("content-type") !== "application/octet-stream") return fail(415)
    const body = await readBody(request, bytesPerSecond * 30)
    if (body instanceof Response) return fail(body.status)
    if (!body || body.length < bytesPerSecond || body.length % 2) return fail(400)
    audio = body
  }
  try {
    // Only the link token goes to Go. The API rechecks consent, current access
    // and the account's shared daily budget on each provider request.
    const permit = await fetch(mediaClipUrl("transcription"), {
      method: checkOnly ? "GET" : "POST",
      headers: { Authorization: token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
    })
    if (permit.status !== 204) return fail([401, 403, 429].includes(permit.status) ? permit.status : 503)
    if (!audio) return new Response(null, { status: 204, headers })
    const data = new FormData()
    data.append("file", wav(audio), "audio.wav")
    data.append("model", "whisper-large-v3")
    data.append("language", "ja")
    data.append("temperature", "0")
    data.append("response_format", "verbose_json")
    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: data,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(45000)]),
    })
    if (!response.ok) return fail(response.status === 429 ? 429 : 502)
    const { segments } = await response.json()
    if (!Array.isArray(segments) || segments.length > 128) return fail(502)
    const duration = audio.length / bytesPerSecond
    const lines = []
    for (const segment of segments) {
      const { start, end, text, no_speech_prob, avg_logprob, compression_ratio } = segment ?? {}
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start >= end ||
        end > duration + 0.1 ||
        typeof text !== "string" ||
        !text.trim() ||
        text.length > 300 ||
        no_speech_prob > 0.9 ||
        (no_speech_prob > 0.6 && !(avg_logprob >= -0.7)) ||
        avg_logprob < -1 ||
        compression_ratio > 2.4
      )
        continue
      lines.push({
        start_ms: Math.round(start * 1000),
        end_ms: Math.round(Math.min(end, duration) * 1000),
        text: text.trim(),
      })
    }
    return Response.json({ segments: lines }, { headers })
  } catch {
    return fail(503)
  }
}

export function HEAD(request: Request) {
  return transcribe(request, true)
}
export function POST(request: Request) {
  return transcribe(request, false)
}
