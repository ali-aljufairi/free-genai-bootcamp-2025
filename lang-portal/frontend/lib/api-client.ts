import * as Sentry from "@sentry/nextjs"

export class ApiError extends Error {
  readonly status?: number
  readonly code?: string

  constructor(message: string, options?: { status?: number; code?: string }) {
    super(message)
    this.name = "ApiError"
    this.status = options?.status
    this.code = options?.code
  }
}

type Options = Pick<RequestInit, "headers" | "signal">

function errorMessage(data: unknown, status: number) {
  if (data && typeof data === "object") {
    if ("message" in data && typeof data.message === "string") return data.message
    if ("error" in data) {
      const reason = data.error
      if (typeof reason === "string") return reason
      if (reason && typeof reason === "object") {
        if ("message" in reason && typeof reason.message === "string") return reason.message
        if ("error" in reason && typeof reason.error === "string") return reason.error
      }
    }
  }
  return "Request failed (" + status + ")"
}

export class ApiClient {
  private readonly getToken: () => Promise<string | null>

  constructor(getToken: () => Promise<string | null>) {
    this.getToken = getToken
  }

  private async request<T>(method: string, path: string, body: unknown, options: Options = {}): Promise<T> {
    if (!path.startsWith("/api/") || path.includes("\\")) throw new ApiError("Invalid API path")
    const token = await this.getToken()
    if (!token) throw new ApiError("Sign in again to continue.", { status: 401 })

    const headers = new Headers(options.headers)
    headers.set("Authorization", "Bearer " + token)
    if (body !== undefined) headers.set("Content-Type", "application/json")
    let response: Response
    try {
      response = await fetch(path, {
        method,
        headers,
        body: JSON.stringify(body),
        signal: options.signal,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
      })
    } catch (cause) {
      if (options.signal?.aborted) throw cause
      Sentry.captureMessage("API connection failed", { tags: { method } })
      throw new ApiError("Couldn’t reach Sorami. Check your connection and try again.")
    }
    if (response.status === 204) return undefined as T
    const data: unknown = await response.json().catch(() => undefined)
    if (response.status >= 500) {
      Sentry.captureMessage("API server error", { tags: { method, status: response.status } })
    }
    if (
      !response.ok ||
      data === undefined ||
      (data && typeof data === "object" && "success" in data && data.success === false)
    ) {
      const details =
        data && typeof data === "object" && "error" in data && typeof data.error === "object"
          ? data.error
          : data
      const code =
        details && typeof details === "object" && "code" in details && typeof details.code === "string"
          ? details.code
          : undefined
      throw new ApiError(errorMessage(data, response.status), { status: response.status, code })
    }
    if (data && typeof data === "object" && "success" in data && data.success === true && "data" in data) {
      return data.data as T
    }
    return data as T
  }

  get<T>(path: string, options?: Options) {
    return this.request<T>("GET", path, undefined, options)
  }

  post<T>(path: string, body?: unknown, options?: Options) {
    return this.request<T>("POST", path, body, options)
  }

  put<T>(path: string, body: unknown, options?: Options) {
    return this.request<T>("PUT", path, body, options)
  }

  delete<T>(path: string, options?: Options) {
    return this.request<T>("DELETE", path, undefined, options)
  }
}
