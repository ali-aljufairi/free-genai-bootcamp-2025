import "server-only"
import { serviceUrl } from "./service-url"
import { getSession, unauthorized } from "./session"

const unavailable = () =>
  Response.json(
    { error: "Unable to verify your study plan. Try again.", code: "PLAN_UNAVAILABLE" },
    { status: 503 },
  )

export async function studyAccess(request: Request) {
  const session = await getSession()
  if (!session) return unauthorized()
  if (request.signal.aborted) return new Response(null, { status: 499 })
  try {
    const token = await session.getToken()
    if (!token) return unauthorized()
    const response = await fetch(serviceUrl("langportal", "/api/langportal/subscription/plan"), {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
      cache: "no-store",
      redirect: "error",
    })
    if (response.status === 401) return unauthorized()
    if (!response.ok) return unavailable()
    const { plan } = await response.json()
    if (plan === "free") {
      return Response.json({ error: "A study plan is required", code: "PLAN_REQUIRED" }, { status: 403 })
    }
    if (plan !== "basic" && plan !== "pro") return unavailable()
    return { ...session, token }
  } catch {
    return request.signal.aborted ? new Response(null, { status: 499 }) : unavailable()
  }
}
