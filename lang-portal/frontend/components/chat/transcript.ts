import type { UIMessage } from "ai"
import * as z from "zod"
import { availableModels, availablePrompts } from "@/ai/config"
import type { SaveChatSessionRequest } from "@/types/api"

export function messageText(message: UIMessage) {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("")
}

function recoverModel(value: unknown) {
  switch (value) {
    case "llama-3.3-70b-versatile":
      return "balanced"
    case "llama-3.1-8b-instant":
      return "fast"
    case "deepseek-r1-distill-llama-70b":
      return "reasoning"
    default:
      return value
  }
}

const transcript = z.object({
  session_id: z.string(),
  model_used: z.preprocess(recoverModel, z.enum(availableModels.map((model) => model.id))),
  prompt_used: z.enum(availablePrompts.map((prompt) => prompt.id)),
  messages: z
    .array(
      z.object({
        id: z.string(),
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      }),
    )
    .min(1),
})

export function readPending(key: string, sessionId: string) {
  try {
    const draft = transcript.safeParse(JSON.parse(sessionStorage.getItem(key) ?? "null"))
    if (draft.success && draft.data.session_id === sessionId) return draft.data
  } catch {}
}

export function createTranscriptSaver(key: string, request: typeof fetch, onSaved: () => void) {
  let last: { body: string; promise: Promise<void> } | undefined

  async function persist(body: string, sessionId: string) {
    const response = await request("/api/langportal/chat/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body,
      keepalive: new TextEncoder().encode(body).byteLength <= 65536,
    })
    const result = await response.json()
    const saved = result.data ?? result
    if (result.success === false || saved.session_id !== sessionId) {
      throw new Error("Missing save confirmation")
    }
    try {
      if (sessionStorage.getItem(key) === body) sessionStorage.removeItem(key)
    } catch {}
    onSaved()
  }

  return function save(snapshot: SaveChatSessionRequest, draftOnly = false) {
    if (!snapshot.messages.length) return Promise.resolve()
    const body = JSON.stringify(snapshot)
    if (last?.body === body) return last.promise

    try {
      sessionStorage.setItem(key, body)
    } catch {}
    if (draftOnly) return Promise.resolve()
    const promise = last
      ? last.promise.catch(() => undefined).then(() => persist(body, snapshot.session_id))
      : persist(body, snapshot.session_id)
    last = { body, promise }
    void promise.catch(() => {
      if (last?.promise === promise) last = undefined
    })
    return promise
  }
}
