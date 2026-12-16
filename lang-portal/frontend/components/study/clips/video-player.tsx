"use client"

import { useEffect, useRef, useState } from "react"
import { Maximize, Minimize, Pause, Play, RotateCcw } from "lucide-react"
import * as z from "zod"
import { useStudyPreference } from "@/stores/study-preferences"

const toggleSchema = z.boolean()
export function useClipAutoplay() {
  return useStudyPreference("clip-autoplay", toggleSchema, true)
}

interface VideoProps {
  src: string
  poster?: string
  label: string
  autoplay?: boolean
  onError: () => void
  onEnded?: () => void
}

export function StudyVideo({ src, poster, label, autoplay, onError, onEnded }: VideoProps) {
  const video = useRef<HTMLVideoElement>(null)
  const theater = useRef<HTMLDivElement>(null)
  const [playing, setPlaying] = useState(false)
  const [ended, setEnded] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const startOnLoad = useRef(autoplay)

  function play(el: HTMLVideoElement, replay = false) {
    if (replay || el.ended) el.currentTime = 0
    void el.play().catch((e: unknown) => {
      if (e instanceof DOMException && e.name === "NotAllowedError") setPlaying(false)
    })
  }
  function toggle() {
    const el = video.current
    if (!el) return
    if (el.paused || el.ended) play(el)
    else el.pause()
  }

  useEffect(() => {
    const el = video.current
    if (!el) return
    function onKey(e: KeyboardEvent) {
      if (
        (startOnLoad.current === undefined && !theater.current?.contains(e.target as Node)) ||
        e.defaultPrevented ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof Element &&
          e.target.closest(
            'input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"], [role="menu"]',
          ))
      )
        return
      const key = e.key.toLowerCase()
      if (key === " " && e.target instanceof Element && e.target.closest("a,button,summary")) return
      if (key === " " || key === "k") {
        e.preventDefault()
        toggle()
      } else if (key === "r" && el) {
        e.preventDefault()
        play(el, true)
      }
    }
    function visibility() {
      if (document.hidden) el?.pause()
    }
    function screen() {
      setExpanded(document.fullscreenElement === theater.current)
    }
    window.addEventListener("keydown", onKey)
    document.addEventListener("fullscreenchange", screen)
    document.addEventListener("visibilitychange", visibility)
    if (startOnLoad.current && !document.hidden) play(el)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.removeEventListener("fullscreenchange", screen)
      document.removeEventListener("visibilitychange", visibility)
      el.pause()
    }
  }, [src])

  async function fullscreen() {
    const el = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (theater.current?.requestFullscreen) await theater.current.requestFullscreen()
      else el?.webkitEnterFullscreen?.()
    } catch {
      setExpanded(false)
    }
  }
  const action = playing ? "Pause clip" : ended ? "Replay clip" : "Play clip"
  const Action = playing ? Pause : ended ? RotateCcw : Play
  const Screen = expanded ? Minimize : Maximize
  return (
    <div
      ref={theater}
      className="relative aspect-video w-full overflow-hidden rounded-sm bg-black text-white fullscreen:h-full"
    >
      <video
        ref={video}
        src={src}
        poster={poster}
        className="absolute inset-0 size-full object-contain"
        aria-label={label}
        playsInline
        preload={autoplay === undefined ? "metadata" : "auto"}
        onError={onError}
        onPlay={() => {
          setPlaying(true)
          setEnded(false)
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setEnded(true)
          onEnded?.()
        }}
      />
      <button
        type="button"
        aria-label={action}
        aria-keyshortcuts="K Space"
        onClick={toggle}
        className="group absolute inset-0 grid size-full cursor-pointer place-items-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
      >
        <span
          className={`grid size-14 place-items-center rounded-full bg-black/65 text-white motion-safe:transition-opacity ${playing ? "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" : ""}`}
        >
          <Action className="size-7" fill={ended ? "none" : "currentColor"} aria-hidden />
        </span>
      </button>
      <button
        type="button"
        className="absolute right-1 bottom-1 grid size-11 cursor-pointer place-items-center text-white drop-shadow-[0_1px_2px_black] hover:bg-black/45 focus-visible:outline-white"
        onClick={() => void fullscreen()}
        aria-label={expanded ? "Exit full screen" : "Full screen"}
      >
        <Screen className="size-5" aria-hidden />
      </button>
    </div>
  )
}
