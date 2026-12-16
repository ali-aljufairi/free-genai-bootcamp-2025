"use client"

import { useEffect, useRef, useState } from "react"
import type Vapi from "@vapi-ai/web"
import * as Sentry from "@sentry/nextjs"
import { toast } from "sonner"
import { useVoiceSave } from "@/hooks/api/use-voice-save"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import { ApiError } from "@/lib/api-client"
import type { CallStatus, TranscriptMessage } from "./types"

type CallControls = {
  end: (reason: string) => void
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
  } catch {
    Sentry.captureMessage("Voice call cleanup failed", { tags: { location: "companion-study" } })
  }
}

export function useCompanionCallSession(onComplete: () => void) {
  const save = useVoiceSave("/api/companion-study/save", onComplete)
  const api = useApiClient()
  const [sdk, setSdk] = useState<typeof Vapi | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [callStatus, setCallStatus] = useState<CallStatus>("idle")
  const [error, setError] = useState<string | null>(null)
  const [transcriptMessages, setTranscriptMessages] = useState<TranscriptMessage[]>([])
  const [level, setLevel] = useState(0)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const controls = useRef<CallControls | null>(null)

  useEffect(() => {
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
    const Client = sdk
    if (!Client || !assistantId || controls.current) return

    const sessionId = crypto.randomUUID()
    let current: Vapi | null = null
    let started: Date | null = null
    let messages: TranscriptMessage[] = []
    let nextId = 0
    const controller = new AbortController()
    const interrupted = new Set<string>()
    let microphone: MediaStream | undefined
    let connectionTimer: ReturnType<typeof setTimeout> | undefined
    let finished = false

    function log(event: string) {
      Sentry.addBreadcrumb({
        category: "companion-call",
        message: event,
        data: { sessionId, assistantId },
      })
    }

    function disconnect() {
      controller.abort()
      clearTimeout(connectionTimer)
      microphone?.getTracks().forEach((track) => track.stop())
      const client = current
      current = null
      if (client) void stopClient(client)
    }

    function dispose() {
      finished = true
      disconnect()
    }

    function failStart(message: string) {
      if (finished) return
      dispose()
      controls.current = null
      setError(message)
      setCallStatus("idle")
    }

    function end(reason: string) {
      if (finished) return
      finished = true
      log(reason)
      disconnect()
      setCallStatus("finishing")
      if (started) {
        const ended = new Date()
        const transcript = (role: TranscriptMessage["role"]) =>
          messages
            .filter((message) => !message.isPartial && message.role === role)
            .map((message) => message.text)
            .join(" ")
        save.submit({
          session_id: sessionId,
          assistant_id: assistantId,
          user_transcript: transcript("user"),
          assistant_transcript: transcript("assistant"),
          duration_seconds: Math.max(0, Math.floor((ended.getTime() - started.getTime()) / 1000)),
          started_at: started.toISOString(),
          ended_at: ended.toISOString(),
        })
      } else {
        onComplete()
      }
    }

    function handleError(error: unknown) {
      if (finished) return
      const type = (error as { type?: string } | null)?.type
      if (
        type === "audio-processing-setup-error" ||
        type === "audio-processor-recovery-error" ||
        type === "audio-observer-setup-error"
      )
        return
      Sentry.captureMessage("Voice call connection failed", {
        tags: { location: "companion-study", component: "VapiSDK", stage: started ? "active" : "joining" },
      })
      if (!started) {
        failStart("Couldn’t join your partner’s audio. Check your connection and try again.")
      } else {
        toast.error("The voice call ended unexpectedly.")
        end("call-error")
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
      if (finished || started) return
      clearTimeout(connectionTimer)
      started = new Date()
      setStartedAt(started.getTime())
      log("call-start")
      setCallStatus("active")
    }

    function networkChanged(channel: string, status: string) {
      if (finished || !started) return
      if (status === "interrupted" || status === "disconnected") {
        if (interrupted.size === 0) {
          log("connection-interrupted")
          setCallStatus("connecting")
          setLevel(0)
          connectionTimer = setTimeout(() => {
            toast.error("Connection lost. We couldn’t reconnect to your partner.")
            end("reconnect-timeout")
          }, 40_000)
        }
        interrupted.add(channel)
      } else if (status === "connected" && interrupted.delete(channel) && interrupted.size === 0) {
        clearTimeout(connectionTimer)
        log("connection-restored")
        setCallStatus("active")
        toast.success("Reconnected")
      }
    }

    async function connect(track: MediaStreamTrack) {
      if (finished || !Client) return
      let call: Parameters<Vapi["reconnect"]>[0]
      try {
        call = await api.post<Parameters<Vapi["reconnect"]>[0]>(
          "/api/companion-study/call",
          { assistantId },
          { signal: controller.signal },
        )
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          failStart("Sign in again to start a conversation.")
        } else {
          failStart(
            error instanceof ApiError && error.code
              ? error.message
              : "Couldn’t start your call. Check your connection and try again.",
          )
        }
        return
      }
      if (finished) return
      try {
        const client = new Client("", undefined, { avoidEval: true }, { audioSource: track })
        current = client
        connectionTimer = setTimeout(
          () => failStart("Couldn’t join the audio room. Try again later."),
          25_000,
        )
        client.on("call-start", connected)
        client.on("call-end", () => {
          if (started) end("call-end")
          else failStart("The call ended before it connected. Please try again.")
        })
        client.on("error", handleError)
        let speaking = false
        client.on("speech-start", () => {
          speaking = true
          if (!interrupted.size && started) setCallStatus("speaking")
        })
        client.on("speech-end", () => {
          speaking = false
          if (!interrupted.size && started) setCallStatus("listening")
        })
        client.on("volume-level", (value) => {
          if (speaking) setLevel(value)
        })
        client.on("local-volume-level", (value) => {
          if (!speaking) setLevel(value)
        })
        client.on("network-connection", (event) => networkChanged(event?.type, event?.event))
        client.on("message", (message) => {
          if (message?.type === "transcript") addMessage(message)
        })
        await client.reconnect(call)
      } catch (error) {
        handleError(error)
      }
    }

    controls.current = { end, dispose }
    setCallStatus("connecting")
    setStartedAt(null)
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
      microphone = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
    } catch (error) {
      failStart(microphoneError(error))
      return
    }
    if (finished) {
      microphone.getTracks().forEach((track) => track.stop())
      return
    }
    const track = microphone.getAudioTracks()[0]
    if (!track || track.readyState !== "live") {
      failStart("No microphone found. Connect a microphone and try again.")
      return
    }
    await connect(track)
  }

  return {
    callStatus,
    retrySave: save.retrySave,
    isVapiInitialized: Boolean(sdk),
    startedAt,
    level,
    transcriptMessages,
    startCall,
    endCall: () => controls.current?.end("manual-hangup"),
    error: loadError ? "Couldn’t load voice calls. Check your connection and reload this page." : error,
  }
}
