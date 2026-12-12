"use client"

import { useSession } from "@clerk/nextjs"
import { ApiError } from "@/lib/api-client"

export function tutorFetch(getToken: () => Promise<string | null>): typeof fetch {
  return async (url, init) => {
    const token = await getToken()
    if (!token) throw new ApiError("Sign in again to continue.", { status: 401 })
    const headers = new Headers(init?.headers)
    headers.set("Authorization", `Bearer ${token}`)
    const response = await fetch(url, { ...init, headers, credentials: "omit", redirect: "error" })
    if (!response.ok) {
      const status = response.status
      if (status === 401) throw new ApiError("Your session expired. Sign in again to continue.", { status })
      if (status === 403) throw new ApiError("Your account doesn’t have access to this activity.", { status })
      if (status === 429) throw new ApiError("Too many requests. Try again in a minute.", { status })
      throw new ApiError("Request failed.", { status })
    }
    return response
  }
}

export function useTutorPost() {
  const { session } = useSession()
  return async function post<T>(path: `/api/${"writing" | "agent"}/${string}`, payload: unknown): Promise<T> {
    if (!session) throw new ApiError("Sign in again to continue.", { status: 401 })
    const request = tutorFetch(() => session.getToken())
    const response = await request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const result = await response.json()
    if (result.success === false) throw new Error("Request failed")
    return result.success === true ? result.data : result
  }
}
