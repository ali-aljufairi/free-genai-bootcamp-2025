import { readBody } from "@/lib/server/request-body"
import { studyAccess } from "@/lib/server/study-access"
import { NextRequest, NextResponse } from "next/server"
import * as Sentry from "@sentry/nextjs"

const MAX_FILE_SIZE = 25 * 1024 * 1024
const ALLOWED_MIME_TYPES = ["audio/webm", "audio/wav", "audio/mp3", "audio/mpeg", "audio/ogg", "audio/flac"]

export async function POST(request: NextRequest) {
  try {
    const session = await studyAccess(request)
    if (session instanceof Response) return session

    const body = await readBody(request, MAX_FILE_SIZE + 64 * 1024, "FILE_TOO_LARGE")
    if (body instanceof Response) return body
    const formData = await new Response(body, {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    })
      .formData()
      .catch(() => null)
    const file = formData?.get("file")

    if (!file) {
      return NextResponse.json({ error: "No audio file provided", code: "NO_FILE" }, { status: 400 })
    }

    if (typeof file === "string" || file.size === 0) {
      return NextResponse.json({ error: "Invalid file format", code: "INVALID_FILE" }, { status: 400 })
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          error: `File size exceeds ${MAX_FILE_SIZE / 1024 / 1024}MB limit`,
          code: "FILE_TOO_LARGE",
        },
        { status: 413 },
      )
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type.split(";")[0].trim().toLowerCase())) {
      return NextResponse.json({ error: "Unsupported audio format", code: "INVALID_FORMAT" }, { status: 400 })
    }

    const groqFormData = new FormData()

    groqFormData.append("file", file)

    groqFormData.append("model", "whisper-large-v3")
    groqFormData.append("response_format", "verbose_json")
    groqFormData.append("language", "ja")
    groqFormData.append("temperature", "0.0")

    const apiKey = process.env.GROQ_API_KEY
    if (!apiKey) {
      Sentry.captureMessage("GROQ_API_KEY not configured", "error")
      return NextResponse.json(
        { error: "Transcription service not configured", code: "CONFIG_ERROR" },
        { status: 500 },
      )
    }

    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: groqFormData,
      redirect: "error",
    })

    if (!response.ok) {
      Sentry.captureMessage("Groq transcription failed", {
        level: "error",
        extra: { status: response.status },
      })

      return NextResponse.json(
        { error: "Transcription failed", code: "API_ERROR" },
        { status: response.status },
      )
    }

    const transcription = await response.json()

    return NextResponse.json({
      text: transcription.text,
      language: transcription.language,
      duration: transcription.duration,
    })
  } catch {
    return NextResponse.json({ error: "Failed to transcribe audio", code: "UNKNOWN_ERROR" }, { status: 500 })
  }
}
