import "server-only"

export async function readBody(request: Request, maxBytes: number, limitCode = "PAYLOAD_TOO_LARGE") {
  if (!request.body) return undefined
  const reader = request.body.getReader()
  let size = 0
  const chunks: Uint8Array[] = []
  try {
    if (Number(request.headers.get("content-length")) <= maxBytes) {
      while (true) {
        const { value, done } = await reader.read()
        if (done) return Buffer.concat(chunks, size)
        size += value.byteLength
        if (size > maxBytes) break
        chunks.push(value)
      }
    }
    await reader.cancel()
    return Response.json({ error: "Request too large", code: limitCode }, { status: 413 })
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 })
  } finally {
    reader.releaseLock()
  }
}

export async function readJson(request: Request, maxBytes = 128 * 1024): Promise<unknown> {
  const body = await readBody(request, maxBytes)
  if (body instanceof Response || !body) return body
  try {
    return JSON.parse(body.toString("utf8"))
  } catch {
    return null
  }
}
