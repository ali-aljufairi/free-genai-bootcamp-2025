import type { ClipMedia } from "@/types/api"
import { embedSource } from "./youtube"

/**
 * Plays one clip. Jellyfin clips come from the learner's own media server; YouTube moments play in
 * YouTube's own privacy-enhanced player. Subtitles stay hidden because they are the answer.
 */
export function ClipPlayer({ clip }: { clip: ClipMedia }) {
  const seconds = Math.max(1, Math.round(clip.duration_ms / 1000))
  const label = `Clip from ${clip.series}, ${seconds} seconds`
  const youtube =
    clip.kind === "youtube"
      ? embedSource(clip.url, clip.start_ms ?? 0, clip.end_ms ?? clip.duration_ms)
      : null
  return (
    <figure lang="en" className="space-y-2">
      {youtube ? (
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
        <video
          key={clip.url}
          className="aspect-video w-full rounded-sm bg-black"
          src={clip.url}
          poster={clip.poster_url ?? undefined}
          aria-label={label}
          controls
          playsInline
          preload="metadata"
        />
      )}
      <figcaption className="text-sm text-muted-foreground">
        {[clip.series, clip.episode, clip.title].filter(Boolean).join(" · ")}
      </figcaption>
    </figure>
  )
}
