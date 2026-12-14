import { NextRequest } from "next/server"
import { encodeServicePath } from "@/lib/server/service-url"
import { createErrorResponse } from "@/lib/api-utils"
import { proxyGet } from "@/lib/api-proxy"

interface Params {
  courseId: string
}

export async function GET(request: NextRequest, { params }: { params: Promise<Params> }) {
  const { courseId } = await params
  const segment = encodeServicePath([courseId])
  if (!segment) return createErrorResponse("Invalid course ID", "INVALID_PATH", 400)
  return proxyGet(request, `/api/langportal/flashcards/courses/${segment}/units`)
}
