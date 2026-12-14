"use client"

import { Volume2, Pause } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import styles from "./learn.module.css"

let activeClip: HTMLAudioElement | null = null

export default function Listen({ slug, index, term }: { slug: string; index: number; term: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    const clip = ref.current
    return () => {
      if (activeClip === clip) activeClip = null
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
    activeClip?.pause()
    activeClip = clip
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
        className={styles.audio}
        aria-label={(playing ? "Pause " : "Hear ") + term}
        aria-description="AI-generated pronunciation"
        title={playing ? "Pause pronunciation" : "Listen to the pronunciation"}
      >
        {playing ? <Pause size={21} /> : <Volume2 size={21} />}
        AI voice
      </button>
      {error && <small role="status">Audio unavailable. Try again.</small>}
    </>
  )
}
