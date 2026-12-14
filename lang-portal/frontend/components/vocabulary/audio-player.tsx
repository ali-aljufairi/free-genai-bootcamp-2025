"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, Square, Volume2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { setPronunciationActive } from "@/lib/study-sounds"

interface AudioPlayerProps {
  audioPath?: string | null
  text: string
  className?: string
}

let stopActive: (() => void) | undefined

export function AudioPlayer({ audioPath, text, className }: AudioPlayerProps) {
  const [status, setStatus] = useState<"idle" | "loading" | "playing">("idle")
  const stop = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => stop.current?.(), [audioPath, text])

  function play() {
    if (stop.current) {
      stop.current()
      return
    }
    stopActive?.()
    setPronunciationActive(true)
    let recording: HTMLAudioElement | undefined
    let speech: SpeechSynthesisUtterance | undefined
    function finish() {
      if (stop.current !== finish) return
      stop.current = undefined
      stopActive = undefined
      setPronunciationActive(false)
      recording?.pause()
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

    if (!audioPath?.trim()) {
      speak()
      return
    }
    setStatus("loading")
    try {
      recording = new Audio(audioPath)
      recording.onplaying = () => {
        if (stop.current === finish && recording) setStatus("playing")
      }
      recording.onended = () => {
        if (recording) finish()
      }
      recording.onerror = speak
      void recording.play().catch(speak)
    } catch {
      speak()
    }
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
      title={label}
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
