export function createErrorResponse(message: string, code: string, status: number): Response {
  return Response.json({ error: { error: message, code }, success: false }, { status })
}

export function createSuccessResponse<T>(data: T, status: number = 200): Response {
  return Response.json({ data, success: true }, { status })
}

export async function handleBackendError(response: Response): Promise<Response> {
  try {
    const errorData = await response.json()

    if (errorData.error && errorData.code) {
      return createErrorResponse(errorData.error, errorData.code, response.status)
    }

    return createErrorResponse(
      errorData.error || errorData.message || "Backend error",
      "BACKEND_ERROR",
      response.status,
    )
  } catch {
    return createErrorResponse(
      `Backend request failed with status ${response.status}`,
      "BACKEND_REQUEST_FAILED",
      response.status,
    )
  }
}
