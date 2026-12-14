import { mediaClipSyncUrl } from "@/lib/server/service-url"
import { readBody } from "@/lib/server/request-body"

// Media servers running the Sorami plugin for Jellyfin post their clip lists
// here. They sign in with a learner's link token, not a Clerk session, so this
// route is public; the lang-portal API checks the token.
const MAX_BYTES = 4 * 1024 * 1024
const LINK_TOKEN = /^Bearer smc_[A-Za-z0-9_-]{43}$/

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request): Promise<Response> {
  if (request.headers.get("origin")) return fail("Browser requests are not accepted", 403)
  const authorization = request.headers.get("authorization") ?? ""
  if (!LINK_TOKEN.test(authorization)) return fail("Invalid link token", 401)
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return fail("Send the clips as JSON", 415)
  }
  const body = await readBody(request, MAX_BYTES)
  if (body instanceof Response) return body
  if (!body?.length) return fail("Send the clips as JSON", 400)

  let target: URL
  try {
    target = mediaClipSyncUrl()
  } catch {
    return fail("Server configuration error", 500)
  }
  let response: Response
  try {
    response = await fetch(target, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: new Uint8Array(body),
    })
  } catch {
    return fail("Sorami is unavailable; try again later", 503)
  }
  const headers = new Headers({ "Cache-Control": "no-store", "Content-Type": "application/json" })
  const retry = response.headers.get("retry-after")
  if (retry && /^\d{1,4}$/.test(retry)) headers.set("Retry-After", retry)
  return new Response(await response.text(), { status: response.status, headers })
}
