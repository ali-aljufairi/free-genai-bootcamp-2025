"use client"

import { useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { useQuery } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import type { ClipMedia } from "@/types/api"
import { embedSource } from "./youtube"

function JellyfinPlayer({ id, label }: { id: number; label: string }) {
  const { userId } = useAuth()
  const api = createApiService(useApiClient())
  const [failed, setFailed] = useState(false)
  const playback = useQuery({
    queryKey: ["clips", userId, "playback", id],
    queryFn: () => api.clips.playback(id),
    enabled: !!userId,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  if (failed || playback.isError) {
    return (
      <div className="space-y-2 rounded-sm border border-border p-4">
        <p role="alert">
          Can’t play this clip. Check that Jellyfin opens on this device. For a private server, reconnect to
          your home network or Tailscale and check your browser’s local network permission.
        </p>
        <button
          type="button"
          className="action"
          disabled={playback.isFetching}
          onClick={() => {
            void playback.refetch().then(() => setFailed(false))
          }}
        >
          Retry clip
        </button>
      </div>
    )
  }
  if (!playback.data) return <p role="status">Loading clip…</p>
  return (
    <video
      className="aspect-video w-full rounded-sm bg-black"
      src={playback.data.url}
      poster={playback.data.poster_url}
      aria-label={label}
      onError={() => setFailed(true)}
      controls
      playsInline
      preload="metadata"
    />
  )
}

export function ClipPlayer({ clip }: { clip: ClipMedia }) {
  const seconds = Math.max(1, Math.round(clip.duration_ms / 1000))
  const label = `Clip from ${clip.series}, ${seconds} seconds`
  const youtube = clip.kind === "youtube" ? embedSource(clip.url, clip.start_ms ?? 0, clip.end_ms) : null
  return (
    <figure lang="en" className="space-y-2">
      {clip.kind === "video" ? (
        <JellyfinPlayer key={clip.clip_id} id={clip.clip_id} label={label} />
      ) : youtube ? (
        <iframe
          key={youtube}
          className="aspect-video w-full rounded-sm bg-black"
          src={youtube}
          title={label}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          allowFullScreen
        />
      ) : (
        <p role="alert">This YouTube moment is unavailable.</p>
      )}
      <figcaption className="text-sm text-muted-foreground">
        {[clip.series, clip.episode, clip.title, clip.transcribed ? "Auto-transcribed" : null]
          .filter(Boolean)
          .join(" · ")}
      </figcaption>
    </figure>
  )
}

export function ClipReplay({ clip }: { clip: ClipMedia }) {
  const [open, setOpen] = useState(false)
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-primary">Replay clip</summary>
      {open ? (
        <div className="mt-2 max-w-xl">
          <ClipPlayer clip={clip} />
        </div>
      ) : null}
    </details>
  )
}
