"use client"

import { useCallback, useEffect, useLayoutEffect, useRef } from "react"
import { Volume2, VolumeX } from "lucide-react"
import * as z from "zod"
import { useStudyPreference } from "@/stores/study-preferences"
import { playStudySound, stopStudySound, type StudySound } from "@/lib/study-sounds"

const soundSetting = z.boolean()

function useSoundSetting() {
  return useStudyPreference("sounds", soundSetting, true, "visitor")
}

export function useStudySound() {
  const [enabled] = useSoundSetting()
  const active = useRef(enabled)
  useLayoutEffect(() => {
    active.current = enabled
    return () => {
      active.current = false
    }
  }, [enabled])
  return useCallback((sound: StudySound) => {
    if (active.current) void playStudySound(sound)
  }, [])
}

export function SoundToggle({
  className = "",
  showState = false,
}: {
  className?: string
  showState?: boolean
}) {
  const [enabled, setEnabled] = useSoundSetting()
  useEffect(() => {
    if (!enabled) stopStudySound()
  }, [enabled])
  const Icon = enabled ? Volume2 : VolumeX
  return (
    <button
      type="button"
      role="switch"
      aria-label="Study sounds"
      aria-checked={enabled}
      title={enabled ? "Mute study sounds" : "Turn on study sounds"}
      className={
        "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 font-medium hover:text-primary " +
        className
      }
      onClick={() => {
        setEnabled(!enabled)
        if (enabled) stopStudySound()
        else void playStudySound("correct")
      }}
    >
      <Icon size={19} aria-hidden />
      {showState && (enabled ? "On" : "Off")}
    </button>
  )
}
