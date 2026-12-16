"use client"

import { useCallback, useEffect, useLayoutEffect, useRef } from "react"
import { Speaker } from "@/components/ui/speaker"
import { z } from "zod"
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
  return (
    <button
      type="button"
      role="switch"
      aria-label="Study sounds"
      aria-checked={enabled}
      title={enabled ? "Mute study sounds" : "Turn on study sounds"}
      className={"sound-control gap-2 font-medium hover:text-primary " + className}
      onClick={() => {
        setEnabled(!enabled)
        if (enabled) stopStudySound()
        else void playStudySound("correct")
      }}
    >
      <Speaker muted={!enabled} />
      {showState && (enabled ? "On" : "Off")}
    </button>
  )
}
