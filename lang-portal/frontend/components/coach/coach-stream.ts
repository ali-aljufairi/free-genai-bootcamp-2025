import { isCoachLink, type CoachEvent, type CoachContext, type CoachMessage } from "@/lib/coach"

type Reply = CoachEvent | { type: "plan" | "invalid"; text: string }

export async function* askCoach(
  messages: CoachMessage[],
  context: CoachContext,
  signal: AbortSignal,
): AsyncGenerator<Reply> {
  const response = await fetch("/api/coach", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
    body: JSON.stringify({ messages, context }),
    signal,
  })
  if (!response.ok || !response.body) {
    if (response.status === 400 || response.status === 413) {
      yield {
        type: "invalid",
        text: "Please rephrase your question and leave out passwords, keys and other private details.",
      }
    } else if (response.status === 403)
      yield { type: "plan", text: "Ask Mochi is included with a study plan." }
    else if (response.status === 401) yield { type: "error", text: "Sign in again to continue." }
    else if (response.status === 429)
      yield { type: "error", text: "Please wait a minute before asking again." }
    else yield { type: "error", text: "Mochi couldn’t reply. Please try again." }
    return
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ""
  try {
    while (true) {
      const { done, value } = await reader.read()
      const lines = (buffer + (value ?? "")).split("\n")
      buffer = done ? "" : lines.pop()!
      for (const line of lines) {
        if (!line.trim()) continue
        const event: CoachEvent = JSON.parse(line)
        if (event.type === "done") {
          yield { ...event, links: event.links.filter(isCoachLink) }
          return
        }
        if (typeof event.text !== "string") throw new Error("Missing coach text")
        if (event.type === "status" || event.type === "delta") yield event
        else if (event.type === "error") {
          yield event
          return
        }
      }
      if (done) throw new Error("Incomplete reply")
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
