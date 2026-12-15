export type StartupScope = "dashboard" | "queues" | "clips" | "shell"

// Only a new document needs to populate the account's query client.
export function startupScope(path: string, method: string, headers: Headers): StartupScope | undefined {
  if (
    method !== "GET" ||
    path.startsWith("/api/") ||
    headers.has("rsc") ||
    headers.has("next-router-prefetch") ||
    headers.has("next-router-state-tree")
  )
    return

  // A browser can reuse a prefetched document on navigation without contacting
  // the server again. A resource prefetch can also accept HTML, so check both fields.
  const prefetch = headers.get("purpose") === "prefetch" || headers.get("sec-purpose")?.includes("prefetch")
  if (
    prefetch &&
    (headers.get("sec-fetch-mode") !== "navigate" || headers.get("sec-fetch-dest") !== "document")
  )
    return

  if (path === "/dashboard") return "dashboard"
  if (path === "/study" || path === "/srs-review") return "queues"
  if (path === "/study/clips") return "clips"
  return "shell"
}
