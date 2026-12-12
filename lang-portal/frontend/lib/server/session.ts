import "server-only"
import { auth } from "@clerk/nextjs/server"

export async function getSession() {
  const session = await auth()
  if (!session.userId || session.sessionClaims?.sts === "pending") return null

  const parties = process.env.CLERK_AUTHORIZED_PARTIES?.split(",")
    .map((party) => party.trim())
    .filter(Boolean)
  if (parties?.length && !parties.includes(session.sessionClaims?.azp ?? "")) return null

  return { userId: session.userId, getToken: session.getToken }
}

export function unauthorized() {
  return Response.json({ error: "Authentication required", code: "AUTH_REQUIRED" }, { status: 401 })
}
