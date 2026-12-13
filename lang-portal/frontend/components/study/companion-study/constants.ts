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

export type VapiErrorDetails = {
  type?: string
  stage?: string
  status?: number
  code?: string
  nestedType?: string
  message: string
}

const MESSAGE_KEYS = ["message", "errorMsg", "errorDetail", "error", "reason"] as const

// Vapi emits plain objects such as { type, stage, error, context, ... } rather than
// Error instances, and when its API rejects a call the reason sits several levels
// deep (error.message.message). Walk the usual keys to find readable text.
function findMessage(value: unknown, depth = 0): string | undefined {
  if (depth > 4 || value == null) return undefined
  if (typeof value === "string") return value.trim() || undefined
  if (Array.isArray(value)) {
    const parts = value.map((item) => findMessage(item, depth + 1)).filter(Boolean)
    return parts.length ? parts.join("; ") : undefined
  }
  if (value instanceof Error) return value.message || value.name
  if (typeof value === "object") {
    const record = value as Record<string, unknown>
    for (const key of MESSAGE_KEYS) {
      const found = findMessage(record[key], depth + 1)
      if (found) return found
    }
  }
  return undefined
}

function findStatus(value: unknown, depth = 0): number | undefined {
  if (depth > 4 || !value || typeof value !== "object") return undefined
  const record = value as Record<string, unknown>
  for (const key of ["statusCode", "status"]) {
    const candidate = record[key]
    if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate
  }
  for (const key of MESSAGE_KEYS) {
    const found = findStatus(record[key], depth + 1)
    if (found !== undefined) return found
  }
  return undefined
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function asText(value: unknown) {
  return value == null ? undefined : String(value)
}

export function describeVapiError(error: unknown): VapiErrorDetails {
  if (typeof error === "string") return { message: error }
  if (error instanceof Error) {
    return { message: error.message || error.name, code: asText((error as { code?: unknown }).code) }
  }
  const record = asRecord(error)
  const nested = asRecord(record.error)
  return {
    type: typeof record.type === "string" ? record.type : undefined,
    stage: typeof record.stage === "string" ? record.stage : undefined,
    status: findStatus(error),
    code: asText(record.code ?? nested.code),
    nestedType: typeof nested.type === "string" ? nested.type : undefined,
    message: findMessage(error) ?? "Unknown Vapi error",
  }
}

// Sentry titles a plain object "Object captured as exception" and drops the nested
// reason, so report Vapi errors as a real Error whose message says what failed.
export function toVapiException(error: unknown, details = describeVapiError(error)): Error {
  if (error instanceof Error) return error
  const where = [
    details.type,
    details.stage && `stage ${details.stage}`,
    details.status && `HTTP ${details.status}`,
  ]
    .filter(Boolean)
    .join(", ")
  const exception = new Error(where ? `${details.message} (${where})` : details.message)
  exception.name = "VapiError"
  return exception
}

export function isRecoverableError(error: unknown) {
  const details = describeVapiError(error)
  const { status } = details
  if (status !== undefined && status >= 400 && status < 500 && status !== 408) return false
  const description = [details.message, details.type, details.code, details.nestedType]
    .join(" ")
    .toLowerCase()
  if (/unauthorized|forbidden|invalid|permission|not allowed|not found|401|403|404/.test(description))
    return false
  return /network|timeout|timed out|connection|socket|disconnected|failed to connect|failed to fetch/.test(
    description,
  )
}
