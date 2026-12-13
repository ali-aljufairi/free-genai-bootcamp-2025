"use client"

import { useEffect, useRef, useState } from "react"
import type Vapi from "@vapi-ai/web"
import * as Sentry from "@sentry/nextjs"
import { toast } from "sonner"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import {
  MAX_RECONNECT_ATTEMPTS,
  VAPI_PUBLIC_KEY,
  describeVapiError,
  isRecoverableError,
  toVapiException,
} from "./constants"
import type { CallStatus, CompanionStudyProps, TranscriptMessage } from "./types"

type CallControls = {
  end: (reason: string) => Promise<void>
  dispose: () => void
}

function microphoneError(error: unknown) {
  const name = error instanceof Error ? error.name : ""
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Allow microphone access in your browser’s site settings, then start the call again."
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone found. Connect a microphone and try again."
  }
  return "Couldn’t access the microphone. Check your input device and close other apps using it."
}

async function stopClient(client: Vapi) {
  client.removeAllListeners()
  client.on("error", () => {})
  try {
    await client.stop()
  } catch (error) {
    Sentry.captureException(error, { tags: { location: "companion-study", component: "stop" } })
  }
}

export function useCompanionCallSession({ sessionId, onComplete }: CompanionStudyProps) {
  const api = useApiClient()
  const [sdk, setSdk] = useState<typeof Vapi | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [callStatus, setCallStatus] = useState<CallStatus>("idle")
  const [error, setError] = useState<string | null>(null)
  const [reconnectAttempts, setReconnectAttempts] = useState(0)
  const [transcriptMessages, setTranscriptMessages] = useState<TranscriptMessage[]>([])
  const [level, setLevel] = useState(0)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const controls = useRef<CallControls | null>(null)

  useEffect(() => {
    if (!VAPI_PUBLIC_KEY) return
    let disposed = false
    import("@vapi-ai/web")
      .then(({ default: Client }) => {
        if (!disposed) setSdk(() => Client)
      })
      .catch((error) => {
        if (disposed) return
        setLoadError(true)
        Sentry.captureException(error, {
          tags: { location: "companion-study", component: "vapi-module-load" },
        })
      })
    return () => {
      disposed = true
      controls.current?.dispose()
      controls.current = null
    }
  }, [])

  async function startCall(assistantId: string) {
    const key = VAPI_PUBLIC_KEY
    const Client = sdk
    if (!Client || !key || !assistantId || controls.current) return

    let current: Vapi | null = null
    let started: Date | null = null
    let messages: TranscriptMessage[] = []
    let nextId = 0
    let attempts = 0
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let finished = false
    let disposed = false

    function log(event: string) {
      Sentry.addBreadcrumb({
        category: "companion-call",
        message: event,
        data: { sessionId, assistantId, attempts },
      })
    }

    function disconnect() {
      clearTimeout(retryTimer)
      const client = current
      current = null
      if (client) void stopClient(client)
    }

    function dispose() {
      disposed = true
      finished = true
      disconnect()
    }

    function failStart(message: string) {
      if (finished) return
      dispose()
      controls.current = null
      setError(message)
      setCallStatus("idle")
      setReconnectAttempts(0)
    }

    async function end(reason: string) {
      if (finished) return
      finished = true
      log(reason)
      disconnect()
      setCallStatus("finishing")
      setReconnectAttempts(0)
      if (started) {
        const ended = new Date()
        const transcript = (role: TranscriptMessage["role"]) =>
          messages
            .filter((message) => !message.isPartial && message.role === role)
            .map((message) => message.text)
            .join(" ")
        try {
          await api.post("/api/companion-study/save", {
            session_id: sessionId,
            assistant_id: assistantId,
            user_transcript: transcript("user"),
            assistant_transcript: transcript("assistant"),
            duration_seconds: Math.max(0, Math.floor((ended.getTime() - started.getTime()) / 1000)),
            started_at: started.toISOString(),
            ended_at: ended.toISOString(),
          })
          log("save-session-success")
        } catch {
          log("save-session-failed")
          if (!disposed) toast.error("The call ended, but we couldn’t confirm your session was saved.")
        }
      }
      if (disposed) return
      setCallStatus("ended")
      onComplete()
    }

    function reconnect() {
      if (finished) return
      disconnect()
      if (attempts >= MAX_RECONNECT_ATTEMPTS) {
        toast.error("Connection lost. We couldn’t reconnect to your partner.")
        void end("reconnect-exhausted")
        return
      }
      attempts++
      log("reconnect-attempt")
      setReconnectAttempts(attempts)
      setCallStatus("connecting")
      setLevel(0)
      retryTimer = setTimeout(() => void connect(), attempts * 1000)
    }

    function handleError(error: unknown) {
      if (finished) return
      const type = (error as { type?: string } | null)?.type
      if (type === "audio-processing-setup-error" || type === "audio-processor-recovery-error") return
      const recoverable = isRecoverableError(error)
      const details = describeVapiError(error)
      Sentry.captureException(toVapiException(error, details), {
        tags: {
          location: "companion-study",
          component: "VapiSDK",
          recoverable: String(recoverable),
          vapi_error_type: details.type ?? "unknown",
          vapi_stage: details.stage ?? "unknown",
          call_started: String(Boolean(started)),
        },
        contexts: {
          vapi: {
            type: details.type,
            stage: details.stage,
            status: details.status,
            message: details.message,
          },
        },
        extra: { sessionId, assistantId, attempts, vapiEvent: error },
      })
      if (!started) {
        failStart("Couldn’t connect to your partner. Check your connection and try again.")
      } else if (recoverable) {
        reconnect()
      } else {
        toast.error("The voice call ended unexpectedly.")
        void end("call-error")
      }
    }

    function addMessage(message: Record<string, unknown>) {
      const { role, transcript, transcriptType } = message
      if ((role !== "user" && role !== "assistant") || typeof transcript !== "string" || !transcript.trim())
        return
      const partial = messages.findIndex((item) => item.role === role && item.isPartial)
      const next: TranscriptMessage = {
        id: messages[partial]?.id ?? String(++nextId),
        role,
        text: transcript,
        isPartial: transcriptType !== "final",
      }
      messages = partial < 0 ? [...messages, next] : messages.map((item, i) => (i === partial ? next : item))
      setTranscriptMessages(messages)
    }

    function connected() {
      if (finished) return
      if (!started) {
        started = new Date()
        setStartedAt(started.getTime())
        log("call-start")
      } else if (attempts) {
        log("reconnect-success")
        toast.success("Reconnected")
      }
      attempts = 0
      setReconnectAttempts(0)
      setCallStatus("active")
    }

    function statusChanged(status: unknown) {
      if (status === "failed" || status === "disconnected") {
        if (started) reconnect()
        else failStart("The connection was interrupted. Please try again.")
      } else if (status === "connected" && attempts) {
        connected()
      }
    }

    async function connect() {
      if (finished || !Client || !key) return
      let client: Vapi | null = null
      try {
        client = new Client(key)
        current = client
        client.on("call-start", connected)
        client.on("call-end", () => {
          if (started) void end("call-end")
          else failStart("The call ended before it connected. Please try again.")
        })
        client.on("error", handleError)
        let speaking = false
        client.on("speech-start", () => {
          speaking = true
          setCallStatus("speaking")
        })
        client.on("speech-end", () => {
          speaking = false
          setCallStatus("listening")
        })
        client.on("volume-level", (value) => {
          if (speaking) setLevel(value)
        })
        client.on("local-volume-level", (value) => {
          if (!speaking) setLevel(value)
        })
        client.on("network-connection", (event) => statusChanged(event?.event))
        client.addListener?.("status-update", (payload) => statusChanged(payload?.status ?? payload))
        client.on("message", (message) => {
          if (message?.type === "status-update") statusChanged(message.status)
          if (message?.type === "transcript") addMessage(message)
        })
        const result = await client.start(assistantId)
        if (client !== current) {
          if (result) await stopClient(client)
          return
        }
        if (result === null) {
          if (started) reconnect()
          else failStart("Couldn’t connect to your partner. Please try again.")
        }
      } catch (error) {
        if (client === current) handleError(error)
      }
    }

    controls.current = { end, dispose }
    setCallStatus("connecting")
    setTranscriptMessages([])
    setError(null)
    setLevel(0)
    log("start-call-clicked")
    try {
      const limit = await createApiService(api).subscription.checkLimit()
      if (finished) return
      if (!limit.can_start) {
        log("limit-check-blocked")
        failStart(
          limit.plan === "basic"
            ? "You’ve used all your calls this month. Upgrade to Pro for unlimited calls."
            : "Conversation requires a Basic or Pro plan.",
        )
        return
      }
    } catch {
      failStart("Couldn’t check your call allowance. Check your connection and try again.")
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      stream.getTracks().forEach((track) => track.stop())
    } catch (error) {
      failStart(microphoneError(error))
      return
    }
    await connect()
  }

  return {
    callStatus,
    isVapiInitialized: Boolean(sdk),
    reconnectAttempts,
    startedAt,
    level,
    transcriptMessages,
    startCall,
    endCall: () => controls.current?.end("manual-hangup"),
    error: !VAPI_PUBLIC_KEY
      ? "Voice calls aren’t configured on this site."
      : loadError
        ? "Couldn’t load voice calls. Check your connection and reload this page."
        : error,
  }
}
