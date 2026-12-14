import { readJson } from "@/lib/server/request-body"
import { clerkClient } from "@clerk/nextjs/server"
import { z } from "zod"
import { getSession } from "@/lib/server/session"

const clerkId = z
  .string()
  .max(256)
  .regex(/^[A-Za-z0-9_-]+$/)
const cancellation = z.object({
  subscriptionItemId: clerkId,
  subscriptionId: clerkId.optional(),
  clerkSubscriptionId: clerkId.optional(),
  endNow: z.boolean().default(false),
})

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 })

    const body = await readJson(request, 4 * 1024)
    if (body instanceof Response) return body
    const parsed = cancellation.safeParse(body)
    if (!parsed.success) {
      return Response.json({ error: "Invalid cancellation request" }, { status: 400 })
    }

    const { subscriptionItemId, subscriptionId, clerkSubscriptionId, endNow } = parsed.data
    const { billing } = await clerkClient()
    const subscription = await billing.getUserBillingSubscription(session.userId)
    const item = subscription.subscriptionItems.find((entry) => entry.id === subscriptionItemId)
    if (
      !clerkId.safeParse(subscription.id).success ||
      !item ||
      (subscriptionId && subscriptionId !== subscription.id) ||
      (clerkSubscriptionId && clerkSubscriptionId !== subscription.id) ||
      (item.payerId && item.payerId !== subscription.payerId)
    ) {
      return Response.json({ error: "Subscription item not found" }, { status: 403 })
    }

    const data = await billing.cancelSubscriptionItem(item.id, { endNow })
    return Response.json({
      success: true,
      message: endNow
        ? "Subscription canceled immediately"
        : "Subscription will be canceled at the end of the billing period",
      data,
    })
  } catch {
    return Response.json({ error: "Failed to cancel subscription" }, { status: 500 })
  }
}
