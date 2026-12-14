import type { NextRequest } from "next/server"
import { proxyToPython } from "@/lib/server/python-proxy"

function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyToPython("writing", request, context.params)
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE, handle as PATCH }
