import type { ClipMedia } from "@/types/api"

/** Plays one clip from the learner's own media server. Subtitles stay hidden because they are the answer. */
export function ClipPlayer({ clip }: { clip: ClipMedia }) {
  const seconds = Math.max(1, Math.round(clip.duration_ms / 1000))
  return (
    <figure lang="en" className="space-y-2">
      <video
        key={clip.url}
        className="aspect-video w-full rounded-sm bg-black"
        src={clip.url}
        poster={clip.poster_url ?? undefined}
        aria-label={`Clip from ${clip.series}, ${seconds} seconds`}
        controls
        playsInline
        preload="metadata"
      />
      <figcaption className="text-sm text-muted-foreground">
        {[clip.series, clip.episode, clip.title].filter(Boolean).join(" · ")}
      </figcaption>
    </figure>
  )
}
