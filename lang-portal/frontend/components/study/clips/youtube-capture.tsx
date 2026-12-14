"use client"

import { useEffect, useRef, useState } from "react"
import { YOUTUBE_EMBED, recentMoment, subtitleLines, type SubtitleLine } from "./youtube"
import type { SelectedVideo } from "./youtube-discovery"

type Player = {
  getCurrentTime: () => number
  pauseVideo: () => void
  destroy: () => void
}

type PlayerAPI = {
  Player: new (
    frame: HTMLIFrameElement,
    options: { events: { onReady: () => void; onError: () => void } },
  ) => Player
}

let loading: Promise<PlayerAPI> | undefined
function playerAPI(): Promise<PlayerAPI> {
  const host = window as Window & { YT?: PlayerAPI; onYouTubeIframeAPIReady?: () => void }
  if (host.YT?.Player) return Promise.resolve(host.YT)
  if (loading) return loading
  loading = new Promise<PlayerAPI>((resolve, reject) => {
    const script = document.createElement("script")
    const previous = host.onYouTubeIframeAPIReady
    function failed() {
      host.onYouTubeIframeAPIReady = previous
      script.remove()
      loading = undefined
      reject(new Error("Player unavailable"))
    }
    const timeout = window.setTimeout(failed, 12000)
    host.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout)
      host.onYouTubeIframeAPIReady = previous
      if (host.YT?.Player) resolve(host.YT)
      else failed()
      previous?.()
    }
    script.onerror = () => {
      window.clearTimeout(timeout)
      failed()
    }
    script.src = "https://www.youtube.com/iframe_api"
    document.head.appendChild(script)
  })
  return loading
}

type Selection = Omit<SubtitleLine, "japanese"> & { japanese?: string }

export function YouTubeCapture({
  video,
  onSelect,
}: {
  video: SelectedVideo
  onSelect: (value: Selection) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const player = useRef<Player | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading")
  const [short, setShort] = useState(false)
  const [cues, setCues] = useState<SubtitleLine[]>([])
  const [problem, setProblem] = useState("")
  const fileVersion = useRef(0)
  useEffect(() => {
    const target = container.current
    if (!target) return
    let active = true
    const failed = () => {
      if (active) setStatus("failed")
    }
    const timeout = window.setTimeout(failed, 20000)
    const frame = document.createElement("iframe")
    frame.title = "Play " + video.title
    const params = new URLSearchParams({
      enablejsapi: "1",
      origin: location.origin,
      playsinline: "1",
      rel: "0",
      start: String(Math.floor(video.start / 1000)),
    })
    frame.src = YOUTUBE_EMBED + video.id + "?" + params
    frame.className = "aspect-video min-h-[200px] w-full rounded-sm bg-black"
    frame.referrerPolicy = "strict-origin-when-cross-origin"
    frame.allow = "autoplay; encrypted-media; picture-in-picture"
    frame.allowFullscreen = true
    target.appendChild(frame)
    playerAPI()
      .then((api) => {
        if (!active) return
        player.current = new api.Player(frame, {
          events: {
            onReady: () => {
              window.clearTimeout(timeout)
              if (active) setStatus("ready")
            },
            onError: failed,
          },
        })
      })
      .catch(failed)
    return () => {
      active = false
      window.clearTimeout(timeout)
      player.current?.destroy()
      player.current = null
      target.replaceChildren()
    }
  }, [video])
  function capture() {
    const range = recentMoment(player.current?.getCurrentTime() ?? 0)
    setShort(!range)
    if (!range) return
    player.current?.pauseVideo?.()
    onSelect(range)
  }
  async function load(file?: File) {
    const version = ++fileVersion.current
    setProblem("")
    setCues([])
    if (!file) return
    if (file.size > 2 * 1024 * 1024 || !/\.(vtt|srt)$/i.test(file.name)) {
      setProblem("Choose an SRT or VTT file up to 2 MB.")
      return
    }
    try {
      const text = await file.text()
      if (version !== fileVersion.current) return
      const lines = subtitleLines(text)
      if (!lines.length) setProblem("No timed Japanese lines found. Choose a UTF-8 SRT or VTT file.")
      setCues(lines)
    } catch {
      if (version === fileVersion.current) setProblem("Couldn’t read that file.")
    }
  }
  return (
    <div className="space-y-3">
      <div ref={container} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="action" disabled={status !== "ready"} onClick={capture}>
          Use last 8 seconds
        </button>
        <p className="text-sm text-muted-foreground" role="status">
          {status === "failed"
            ? "Player unavailable. Try another video or use a subtitle file."
            : short
              ? "Play at least half a second first."
              : "Play a line, then capture it to set both times."}
        </p>
      </div>
      <details>
        <summary className="cursor-pointer py-2 font-medium text-primary">
          Choose a line from Japanese subtitles
        </summary>
        <p className="mb-2 text-sm text-muted-foreground">
          Use an SRT or VTT file you have permission to use. The file stays on this device. Only the line you
          save is sent to Sorami.
        </p>
        <input
          className="block min-h-11 w-full max-w-full text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-sm file:bg-muted file:px-3"
          type="file"
          accept=".srt,.vtt"
          aria-label="Japanese subtitle file"
          onChange={(e) => void load(e.currentTarget.files?.[0])}
        />
        {problem && <p role="alert">{problem}</p>}
        {cues.length > 0 && (
          <label className="mt-2 block text-sm">
            Choose a timed line
            <select
              className="mt-1 block h-11 w-full min-w-0 truncate rounded-sm border border-border bg-background px-3"
              value=""
              onChange={(e) => {
                const cue = cues[Number(e.currentTarget.value)]
                if (cue) {
                  player.current?.pauseVideo?.()
                  onSelect(cue)
                }
              }}
            >
              <option disabled value="">
                {cues.length} lines available
              </option>
              {cues.map((cue, i) => (
                <option key={i} value={i}>
                  {cue.start} · {cue.japanese}
                </option>
              ))}
            </select>
          </label>
        )}
      </details>
    </div>
  )
}
