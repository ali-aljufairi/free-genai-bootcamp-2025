"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, ChevronRight, Search } from "lucide-react"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import type { YouTubeQuery } from "@/types/api"
import { youtubeDestination } from "./youtube"

export type SelectedVideo = { id: string; title: string; series: string; start: number }
type View = { query: YouTubeQuery; title: string }

export function YouTubeDiscovery({
  userId,
  onChoose,
}: {
  userId: string
  onChoose: (row: SelectedVideo) => void
}) {
  const [input, setInput] = useState("")
  const [views, setViews] = useState<View[]>([])
  const [invalid, setInvalid] = useState(false)
  const api = createApiService(useApiClient())
  const current = views.at(-1)
  const listing = useQuery({
    queryKey: ["youtube", userId, current?.query],
    enabled: !!current,
    queryFn: () => api.clips.youtube(current!.query),
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const videos = current?.query.kind === "playlist"
  function search(text: string) {
    const source = youtubeDestination(text)
    setInvalid(!source)
    if (!source) return
    if (source.kind === "video") {
      onChoose({ id: source.value, title: "YouTube video", series: "", start: source.start })
      return
    }
    setViews([{ query: source, title: source.kind === "playlist" ? "Playlist" : source.value }])
  }
  function open(query: YouTubeQuery, title: string) {
    setViews((previous) => [...previous, { query, title }])
  }
  return (
    <div className="space-y-3">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          search(input)
        }}
      >
        <label htmlFor="youtube-source" className="text-sm font-medium">
          Find a playlist, channel or video
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id="youtube-source"
            type="search"
            className="h-11 min-w-0 flex-1 basis-56 rounded-sm border border-border bg-background px-3"
            autoComplete="off"
            maxLength={1000}
            placeholder="Anime, @channel or YouTube link"
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              setInvalid(false)
            }}
          />
          <button className="action" type="submit">
            <Search className="size-4" aria-hidden /> Search YouTube
          </button>
        </div>
        {invalid && <p role="alert">Enter a playlist name, @channel or a YouTube link.</p>}
      </form>
      {!current && (
        <p className="text-sm text-muted-foreground">
          Try{" "}
          <button
            type="button"
            className="min-h-11 font-medium text-primary underline"
            onClick={() => {
              setInput("@NetflixAnime")
              search("@NetflixAnime")
            }}
          >
            @NetflixAnime
          </button>{" "}
          on YouTube. Searches go to YouTube when you submit.
        </p>
      )}
      {current && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h3 className="min-w-0 break-words font-semibold [overflow-wrap:anywhere]">
              {videos ? "Videos" : "Playlists"} · {current.title}
            </h3>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-medium underline"
              onClick={() => setViews(views.slice(0, -1))}
            >
              <ArrowLeft className="size-4" aria-hidden /> {views.length > 1 ? "Back" : "Clear results"}
            </button>
          </div>
          {listing.isLoading ? (
            <p role="status">Looking on YouTube…</p>
          ) : listing.isError ? (
            <p role="alert">
              Couldn’t load YouTube results. Check the channel or playlist, try again later or use a video
              link.
            </p>
          ) : !listing.data?.items.length ? (
            <p role="status">
              {videos
                ? "No public videos on this page can be embedded."
                : "No public playlists found. Try another search or a channel handle."}
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-sm border border-border">
              {listing.data.items.map((item, i) => (
                <li key={item.id + i} className="px-3 py-1.5">
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm font-medium hover:text-primary"
                    onClick={() =>
                      videos
                        ? onChoose({
                            id: item.id,
                            title: item.title,
                            series: current.title === "Playlist" ? item.channel : current.title,
                            start: 0,
                          })
                        : open({ kind: "playlist", value: item.id }, item.title)
                    }
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">{item.title}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0" />
                  </button>
                  {item.channel_id && current.query.kind === "search" ? (
                    <button
                      type="button"
                      className="min-h-10 text-left text-sm text-muted-foreground underline [overflow-wrap:anywhere]"
                      onClick={() => open({ kind: "channel", value: item.channel_id }, item.channel)}
                    >
                      More from {item.channel}
                    </button>
                  ) : (
                    <p className="pb-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                      {item.channel}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {listing.data?.next && (
            <button
              type="button"
              className="min-h-11 text-sm font-medium underline"
              onClick={() => open({ ...current.query, page: listing.data.next }, current.title)}
            >
              Next page
            </button>
          )}
        </div>
      )}
    </div>
  )
}
