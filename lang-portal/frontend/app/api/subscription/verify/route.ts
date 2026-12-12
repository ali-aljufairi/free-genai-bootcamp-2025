import { clerkClient } from "@clerk/nextjs/server"
import { getSession } from "@/lib/server/session"

const unverified = {
  hasActiveSubscription: false,
  clerkVerified: false,
  stripeVerified: false,
}

export async function GET() {
  try {
    const session = await getSession()
    if (!session) {
      return Response.json({ error: "Unauthorized", ...unverified }, { status: 401 })
    }

    const client = await clerkClient()
    const user = await client.users.getUser(session.userId)
    const plan = user.publicMetadata?.subscription_plan
    const active = plan === "basic" || plan === "pro"
    return Response.json({
      hasActiveSubscription: active,
      plan: active ? plan : null,
      clerkVerified: active,
      stripeVerified: false,
      clerkUserId: session.userId,
      stripeSubscriptionId: null,
      verifiedAt: new Date().toISOString(),
    })
  } catch {
    return Response.json({ error: "Failed to verify subscription", ...unverified }, { status: 500 })
  }
}
