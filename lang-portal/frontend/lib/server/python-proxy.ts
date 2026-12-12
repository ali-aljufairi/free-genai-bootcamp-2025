import "server-only"
import type { NextRequest } from "next/server"
import { readBody } from "./request-body"
import { studyAccess } from "./study-access"
import { encodeServicePath, serviceUrl } from "./service-url"

export async function proxyToPython(
  service: "agent" | "writing",
  request: NextRequest,
  params: Promise<{ path: string[] }>,
) {
  try {
    const session = await studyAccess(request)
    if (session instanceof Response) return session

    const path = encodeServicePath((await params).path)
    if (!path) return Response.json({ error: "Invalid service path" }, { status: 400 })
    const target = serviceUrl(service, `/api/${service}/${path}${request.nextUrl.search}`)
    const body = await readBody(request, service === "writing" ? 25 * 1024 * 1024 : 128 * 1024)
    if (body instanceof Response) return body
    const response = await fetch(target, {
      method: request.method,
      headers: {
        Authorization: `Bearer ${session.token}`,
        "Content-Type": request.headers.get("content-type") || "application/json",
      },
      body,
      cache: "no-store",
      redirect: "error",
    })

    if (!response.ok) {
      const status = response.status
      return Response.json({ error: `Request failed with status ${status}`, status }, { status })
    }
    if (response.status === 204) return new Response(null, { status: 204 })
    return Response.json(await response.json(), { status: response.status })
  } catch {
    return Response.json({ error: `Failed to connect to ${service} service` }, { status: 503 })
  }
}
