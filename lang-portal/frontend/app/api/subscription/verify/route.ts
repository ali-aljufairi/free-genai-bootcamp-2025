import { studyPlan } from "@/lib/server/study-access"

export async function GET(request: Request) {
  const access = await studyPlan(request.signal)
  const headers = { "Cache-Control": "private, no-store" }
  if (access instanceof Response) {
    return Response.json(
      {
        error: access.status === 401 ? "Unauthorized" : "Failed to verify subscription",
        hasActiveSubscription: false,
        clerkVerified: false,
        stripeVerified: false,
      },
      { status: access.status, headers },
    )
  }
  const active = access.plan !== "free"
  return Response.json(
    {
      hasActiveSubscription: active,
      plan: active ? access.plan : null,
      clerkVerified: active && !access.trial,
      stripeVerified: false,
      clerkUserId: access.userId,
      stripeSubscriptionId: null,
      verifiedAt: new Date().toISOString(),
    },
    { headers },
  )
}
