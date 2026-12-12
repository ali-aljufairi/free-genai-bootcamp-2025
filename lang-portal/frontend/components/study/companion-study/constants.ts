import type { AssistantConfig } from "./types"

export const VAPI_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY

export const ASSISTANTS: Record<string, AssistantConfig> = {
  casual: {
    id: "815decc2-cab8-4907-9472-cbd6f882f232",
    name: "Casual Talk",
    description: "Catch up with a friend about your weekend.",
    example: "週末、何してた？",
    meaning: "What did you do over the weekend?",
  },
  interview: {
    id: "709d3490-2dbd-414b-9855-84060073fce9",
    name: "Job Interview",
    description: "Introduce yourself and talk about your experience.",
    example: "本日はよろしくお願いします。",
    meaning: "Thank you for meeting with me today.",
  },
  keigo: {
    id: "e1a9b76f-c493-4a09-ad6b-5e123184bad2",
    name: "Keigo",
    description: "Make a request using respectful Japanese.",
    example: "少々お時間をいただけますか。",
    meaning: "Could I have a moment of your time?",
  },
  angryCustomer: {
    id: "136fcc43-0ba0-4092-999a-d13b871747db",
    name: "Angry Customer",
    description: "Respond to a complaint and offer a solution.",
    example: "ご迷惑をおかけして申し訳ございません。",
    meaning: "I’m very sorry for the inconvenience.",
  },
}

export const MAX_RECONNECT_ATTEMPTS = 3

export function isRecoverableError(error: unknown) {
  const details = error as {
    message?: unknown
    type?: unknown
    code?: unknown
    error?: { errorMsg?: unknown; message?: unknown; type?: unknown; code?: unknown }
  } | null
  const nested = details?.error
  const description = [
    typeof error === "string" ? error : details?.message,
    details?.type,
    details?.code,
    nested?.message,
    nested?.errorMsg,
    nested?.type,
    nested?.code,
  ]
    .join(" ")
    .toLowerCase()
  if (/unauthorized|forbidden|invalid|permission|not allowed|not found|401|403|404/.test(description))
    return false
  return /network|timeout|timed out|connection|socket|disconnected|failed to connect/.test(description)
}
