import { ASSISTANTS } from "@/components/study/companion-study/constants"
import { generationLimit } from "@/lib/server/generation-limit"
import { readJson } from "@/lib/server/request-body"
import { serviceUrl } from "@/lib/server/service-url"
import { getSession, unauthorized } from "@/lib/server/session"
import { siteOrigin } from "@/lib/site"
import * as Sentry from "@sentry/nextjs"
import { z } from "zod"

const reserve = generationLimit()
const requestBody = z.strictObject({
  assistantId: z.string().refine((id) => Object.values(ASSISTANTS).some((item) => item.id === id)),
})
const room = z.object({
  id: z.string().min(1),
  webCallUrl: z.string().optional(),
  transport: z
    .object({
      provider: z.literal("daily").optional(),
      callUrl: z.string().optional(),
      callToken: z.string().min(1).optional(),
    })
    .optional(),
})

function problem(status: number, code: string, error: string) {
  return Response.json({ code, error }, { status })
}

async function checkAllowance(token: string, signal: AbortSignal) {
  const unavailable = () =>
    problem(503, "CHECK_FAILED", "Couldn’t verify your call allowance. Try again later.")
  try {
    const response = await fetch(serviceUrl("langportal", "/api/langportal/subscription/check-limit"), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]),
    })
    if (response.status === 401) return unauthorized()
    if (!response.ok) return unavailable()
    const { plan, can_start } = await response.json()
    if (plan === "free" || plan === "none") {
      return problem(403, "PLAN_REQUIRED", "Conversation requires a Basic or Pro plan.")
    }
    if (plan === "basic" && can_start === false) {
      return problem(403, "CALL_LIMIT", "You’ve used all your calls this month.")
    }
    if (can_start !== true || (plan !== "basic" && plan !== "pro")) return unavailable()
  } catch {
    return signal.aborted ? new Response(null, { status: 499 }) : unavailable()
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return unauthorized()
  const origin = request.headers.get("origin")
  const site = request.headers.get("sec-fetch-site")
  const expected = process.env.NODE_ENV === "development" ? new URL(request.url).origin : siteOrigin
  if (origin !== expected || (site && site !== "same-origin")) {
    return problem(403, "INVALID_ORIGIN", "Start your call from Sorami.")
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return problem(415, "INVALID_TYPE", "Expected a JSON request.")
  }
  const input = await readJson(request, 512)
  if (input instanceof Response) return input
  const parsed = requestBody.safeParse(input)
  if (!parsed.success) return problem(400, "INVALID_SCENARIO", "Choose a conversation scenario.")
  const token = await session.getToken()
  if (!token) return unauthorized()
  const key = process.env.VAPI_PUBLIC_KEY?.trim() || process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY?.trim()
  if (!key) return problem(503, "VOICE_UNCONFIGURED", "Voice calls aren’t configured on this site.")
  if (request.signal.aborted) return new Response(null, { status: 499 })
  const blocked = await checkAllowance(token, request.signal)
  if (blocked) return blocked
  if (request.signal.aborted) return new Response(null, { status: 499 })
  const release = reserve(session.userId)
  if (!release) return problem(429, "CALL_BUSY", "Please wait a moment before starting another call.")
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15_000)])
  const unavailable = () =>
    problem(502, "VOICE_UNAVAILABLE", "Your voice partner is unavailable. Try again later.")
  try {
    const response = await fetch("https://api.vapi.ai/call/web", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      redirect: "error",
      signal,
    })
    if (response.status === 429) return problem(429, "CALL_BUSY", "Calls are busy. Try again in a minute.")
    if (!response.ok) {
      Sentry.captureMessage("Voice provider rejected call creation", { tags: { status: response.status } })
      if ([401, 402, 403].includes(response.status)) {
        return problem(
          503,
          "VOICE_DECLINED",
          "Voice calls are unavailable on Sorami. Please contact support.",
        )
      }
      if ([400, 404].includes(response.status)) {
        return problem(
          503,
          "VOICE_DECLINED",
          "The voice service declined this scenario. Try another scenario or contact support.",
        )
      }
      return unavailable()
    }
    const call = room.safeParse(await response.json())
    if (!call.success) return unavailable()
    const { id, transport, webCallUrl } = call.data
    const url = new URL(webCallUrl || transport?.callUrl || "")
    if (
      url.protocol !== "https:" ||
      !url.hostname.endsWith(".daily.co") ||
      url.port ||
      url.username ||
      url.password ||
      url.pathname === "/"
    )
      return unavailable()
    signal.throwIfAborted()
    return Response.json(
      {
        id,
        webCallUrl: url.href,
        transport: transport?.callToken ? { callToken: transport.callToken } : undefined,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    )
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 })
    if (signal.aborted)
      return problem(504, "CALL_TIMEOUT", "Starting your call took too long. Try again later.")
    return unavailable()
  } finally {
    release()
  }
}
