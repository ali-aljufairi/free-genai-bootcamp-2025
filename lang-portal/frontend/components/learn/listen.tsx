"use client"

import { Pause } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Speaker } from "@/components/ui/speaker"

let current: HTMLAudioElement | null = null

export default function Listen({ slug, index, term }: { slug: string; index: number; term: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    const clip = ref.current
    return () => {
      if (current === clip) current = null
      clip?.pause()
    }
  }, [slug, index])
  const toggle = async () => {
    const clip = ref.current
    if (!clip) return
    if (!clip.paused) {
      clip.pause()
      return
    }
    current?.pause()
    current = clip
    setError(false)
    try {
      clip.currentTime = 0
      await clip.play()
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(true)
    }
  }
  return (
    <>
      <audio
        ref={ref}
        preload="none"
        src={"/lessons/" + slug + "-" + index + ".mp3"}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={toggle}
        className="sound-control"
        aria-label={(playing ? "Pause " : "Hear ") + term}
        aria-description="AI voice"
        title={playing ? "Pause pronunciation" : "Listen to pronunciation · AI voice"}
      >
        {playing ? <Pause fill="var(--sun)" aria-hidden /> : <Speaker size={26} />}
      </button>
      {error && <small role="status">Audio unavailable. Try again.</small>}
    </>
  )
}
