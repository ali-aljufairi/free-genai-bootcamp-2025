import "server-only"
import { getSession } from "@/lib/server/session"
import { serviceUrl } from "@/lib/server/service-url"
import { NextRequest } from "next/server"
import { createErrorResponse, createSuccessResponse, handleBackendError } from "@/lib/api-utils"

export interface ProxyOptions {
  backendPath: string
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH"
  successStatus?: number
}

export async function proxyToBackend(request: NextRequest, options: ProxyOptions): Promise<Response> {
  try {
    const { backendPath, method, successStatus = 200 } = options

    const session = await getSession()
    if (!session) {
      return createErrorResponse("Authentication required", "UNAUTHORIZED", 401)
    }
    const token = await session.getToken()
    if (!token) {
      return createErrorResponse("No authentication token available", "NO_TOKEN", 401)
    }
    const target = serviceUrl("langportal", backendPath)

    let body: unknown = null
    let hasBody = false
    if (method !== "GET") {
      const contentType = request.headers.get("content-type")
      if (contentType?.includes("application/json")) {
        try {
          const text = await request.text()
          if (text && text.trim().length > 0) {
            body = JSON.parse(text)
            hasBody = true
          }
        } catch {
          return createErrorResponse("Invalid JSON in request body", "INVALID_JSON", 400)
        }
      }
    }

    const headers = new Headers()
    headers.set("Authorization", `Bearer ${token}`)

    if (hasBody && body !== null) {
      headers.set("Content-Type", "application/json")
    }

    const response = await fetch(target, {
      redirect: "error",
      method,
      headers,
      body: hasBody && body !== null ? JSON.stringify(body) : undefined,
      cache: "no-store",
    })

    if (!response.ok) {
      return handleBackendError(response)
    }

    return createSuccessResponse(await response.json(), successStatus)
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("Missing required environment variables")) {
        return createErrorResponse("Server configuration error", "CONFIGURATION_ERROR", 500)
      }

      if (error.message.includes("fetch")) {
        return createErrorResponse("Backend service unavailable", "BACKEND_UNAVAILABLE", 503)
      }
    }

    return createErrorResponse("Internal server error", "INTERNAL_ERROR", 500)
  }
}

export async function proxyGet(request: NextRequest, backendPath: string): Promise<Response> {
  return proxyToBackend(request, {
    backendPath,
    method: "GET",
  })
}

export async function proxyPost(request: NextRequest, backendPath: string): Promise<Response> {
  return proxyToBackend(request, {
    backendPath,
    method: "POST",
    successStatus: 201,
  })
}
