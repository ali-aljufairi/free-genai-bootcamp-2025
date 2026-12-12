import { NextRequest } from "next/server"
import { proxyGet } from "@/lib/api-proxy"

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const page = searchParams.get("page") || "1"
  const pageSize = searchParams.get("pageSize") || "10"

  return proxyGet(request, `/api/langportal/flashcards/history?${new URLSearchParams({ page, pageSize })}`)
}
