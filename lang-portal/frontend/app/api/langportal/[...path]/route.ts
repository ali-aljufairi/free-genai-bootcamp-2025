import type { NextRequest } from "next/server"
import { proxyToBackend, type ProxyOptions } from "@/lib/api-proxy"
import { createErrorResponse } from "@/lib/api-utils"
import { encodeServicePath } from "@/lib/server/service-url"

function handler(method: ProxyOptions["method"]) {
  return async (request: NextRequest, context: { params: Promise<{ path: string[] }> }) => {
    const path = encodeServicePath((await context.params).path)
    if (!path) return createErrorResponse("Invalid service path", "INVALID_PATH", 400)
    return proxyToBackend(request, {
      backendPath: `/api/langportal/${path}${request.nextUrl.search}`,
      method,
    })
  }
}

export const GET = handler("GET")
export const POST = handler("POST")
export const PUT = handler("PUT")
export const DELETE = handler("DELETE")
export const PATCH = handler("PATCH")
