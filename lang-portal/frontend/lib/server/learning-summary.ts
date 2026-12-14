import "server-only"
import { learningSummary } from "../learning-summary"
import { serviceUrl } from "./service-url"

// Read fresh data from the verified account. A client may request inclusion,
// but may never supply or select the history sent to a provider.
export async function readLearningSummary(token: string | null, signal: AbortSignal) {
  if (!token?.trim()) return
  try {
    const res = await fetch(serviceUrl("langportal", "/api/langportal/dashboard/learning"), {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.any([signal, AbortSignal.timeout(1500)]),
      cache: "no-store",
      redirect: "error",
    })
    if (!res.ok) {
      await res.body?.cancel()
      return
    }
    const summary = learningSummary.parse(await res.json())
    if (summary.activity.length || summary.terms.length) return summary
  } catch {
    signal.throwIfAborted()
  }
}
