"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, Square, Volume2 } from "lucide-react"
import { toast } from "sonner"
import { useVoice } from "@/components/study/voice"
import { cn } from "@/lib/utils"
import { setPronunciationActive } from "@/lib/study-sounds"

interface AudioPlayerProps {
  audioPath?: string | null
  text: string
  className?: string
}

let stopActive: (() => void) | undefined

export function AudioPlayer({ audioPath, text, className }: AudioPlayerProps) {
  const aiVoice = useVoice()?.[0] && !audioPath?.trim() && text.length <= 100
  const [status, setStatus] = useState<"idle" | "loading" | "playing">("idle")
  const stop = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => stop.current?.(), [audioPath, text, aiVoice])

  function play() {
    if (stop.current) {
      stop.current()
      return
    }
    stopActive?.()
    setPronunciationActive(true)
    const request = new AbortController()
    let objectUrl: string | undefined
    let recording: HTMLAudioElement | undefined
    let speech: SpeechSynthesisUtterance | undefined
    function finish() {
      if (stop.current !== finish) return
      stop.current = undefined
      stopActive = undefined
      setPronunciationActive(false)
      request.abort()
      recording?.pause()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      if (speech) window.speechSynthesis.cancel()
      setStatus("idle")
    }
    stop.current = stopActive = finish

    function unavailable() {
      if (stop.current !== finish) return
      finish()
      toast.error("Audio unavailable", { description: "Check your connection or Japanese speech settings." })
    }

    function speak() {
      if (stop.current !== finish || speech) return
      recording?.pause()
      recording = undefined
      if (!text || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
        unavailable()
        return
      }
      try {
        if (aiVoice) toast("Using your device voice", { id: "voice-fallback" })
        speech = new SpeechSynthesisUtterance(text)
        speech.lang = "ja-JP"
        speech.rate = 0.9
        speech.onend = finish
        speech.onerror = unavailable
        setStatus("playing")
        window.speechSynthesis.speak(speech)
      } catch {
        unavailable()
      }
    }

    async function listen() {
      if (!audioPath?.trim() && !aiVoice) return speak()
      setStatus("loading")
      if (aiVoice) {
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8000)])
        const response = await fetch("/api/pronunciation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal,
        })
        if (!response.ok || response.headers.get("content-type") !== "audio/wav") return speak()
        const blob = await response.blob()
        signal.throwIfAborted()
        objectUrl = URL.createObjectURL(blob)
      }
      recording = new Audio(objectUrl ?? audioPath ?? undefined)
      recording.onplaying = () => {
        if (stop.current === finish && recording) setStatus("playing")
      }
      recording.onended = () => {
        if (recording) finish()
      }
      recording.onerror = speak
      await recording.play()
    }
    void listen().catch(speak)
  }

  const active = status !== "idle"
  const label = active ? "Stop audio" : "Play audio"
  return (
    <button
      type="button"
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center text-primary hover:text-foreground",
        className,
      )}
      onClick={play}
      aria-label={label}
      aria-description={aiVoice ? "AI-generated pronunciation by OpenAI" : undefined}
      title={aiVoice && !active ? "Play AI-generated pronunciation by OpenAI" : label}
      aria-pressed={active}
      disabled={!audioPath && !text}
    >
      {status === "loading" ? (
        <Loader2 size={19} className="motion-safe:animate-spin" aria-hidden />
      ) : active ? (
        <Square size={15} fill="currentColor" aria-hidden />
      ) : (
        <Volume2 size={20} aria-hidden />
      )}
    </button>
  )
}
