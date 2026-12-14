import type { YouTubeQuery } from "@/types/api"

export const YOUTUBE_EMBED = "https://www.youtube-nocookie.com/embed/"

// The server accepts moments from half a second to 30 seconds long.
export const MIN_MOMENT_MS = 500
export const MAX_MOMENT_MS = 30_000

const units: Record<string, number> = { h: 3_600_000, m: 60_000, s: 1_000 }
const videoShape = /^[A-Za-z0-9_-]{11}$/
const youtubeHosts = new Set(["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"])
const idPaths = new Set(["shorts", "embed", "live", "v"])

/** Reads the video id from a YouTube link or a bare id, the same way the server does. */
export function videoId(link: string): string | null {
  const raw = link.trim()
  if (videoShape.test(raw)) return raw
  let url: URL
  try {
    url = new URL(raw.includes("://") ? raw : "https://" + raw)
  } catch {
    return null
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return null
  const host = url.hostname.toLowerCase().replace(/^www\./, "")
  const parts = url.pathname.replace(/^\/+|\/+$/g, "").split("/")
  let id = ""
  if (host === "youtu.be") {
    id = parts[0] ?? ""
  } else if (youtubeHosts.has(host) && parts.length === 1 && parts[0] === "watch") {
    id = url.searchParams.get("v") ?? ""
  } else if (youtubeHosts.has(host) && parts.length === 2 && idPaths.has(parts[0] ?? "")) {
    id = parts[1] ?? ""
  }
  return videoShape.test(id) ? id : null
}

/**
 * Reads a time the way people type it: "83", "1:23", "1:02:03", "1:23.5" or "1m23s".
 * Returns milliseconds, or null when the text isn't a time.
 */
export function parseTime(text: string): number | null {
  const value = text.trim().toLowerCase()
  if (!value) return null
  if (/^\d+(?:\.\d+)?$/.test(value)) return Math.round(Number(value) * 1000)
  if (/^\d+(?::[0-5]?\d){1,2}(?:\.\d+)?$/.test(value)) {
    const parts = value.split(":").map(Number)
    let ms = 0
    for (const part of parts) ms = ms * 60 + part
    return Math.round(ms * 1000)
  }
  const spelled = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(value)
  if (spelled && (spelled[1] || spelled[2] || spelled[3])) {
    const [, h = "0", m = "0", s = "0"] = spelled
    return Math.round(Number(h) * units.h + Number(m) * units.m + Number(s) * units.s)
  }
  return null
}

/** The start time a YouTube link carries in its t= or start= value, in milliseconds. */
export function linkStart(link: string): number | null {
  let url: URL
  try {
    url = new URL(link.trim())
  } catch {
    return null
  }
  const value = url.searchParams.get("t") ?? url.searchParams.get("start")
  return value ? parseTime(value) : null
}

/** Formats milliseconds as "1:05" or "1:02:03". */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, "0")
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`
}

/**
 * The address that plays one moment in YouTube's privacy-enhanced player, or null when the
 * clip isn't a YouTube moment Sorami saved.
 */
export function embedSource(url: string, startMs: number, endMs: number): string | null {
  if (!url.startsWith(YOUTUBE_EMBED)) return null
  const id = url.slice(YOUTUBE_EMBED.length)
  if (!videoShape.test(id)) return null
  const start = Math.max(0, Math.floor(startMs / 1000))
  const end = Math.max(start + 1, Math.ceil(endMs / 1000))
  return `${YOUTUBE_EMBED}${id}?start=${start}&end=${end}&rel=0&playsinline=1`
}

type Destination = YouTubeQuery | { kind: "video"; value: string; start: number }

export function youtubeDestination(input: string): Destination | null {
  const text = input.trim()
  if (!text) return null
  const handle = /^@[\p{L}\p{M}\p{N}_.-]{1,30}$/u
  if (text.startsWith("@")) return handle.test(text) ? { kind: "channel", value: text } : null
  if (!text.includes("://") && !/^[^\s/]+\.[^\s/]+\//.test(text)) {
    if (/^UC[\w-]{22}$/.test(text)) return { kind: "channel", value: text }
    if (/^(PL|UU)[\w-]{14,78}$/.test(text)) return { kind: "playlist", value: text }
    if (videoShape.test(text)) return { kind: "video", value: text, start: 0 }
    return text.length <= 100 ? { kind: "search", value: text } : null
  }
  try {
    const url = new URL(text.includes("://") ? text : "https://" + text)
    const host = url.hostname.replace(/^www\./, "")
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !(youtubeHosts.has(host) || host === "youtu.be")
    )
      return null
    const parts = decodeURIComponent(url.pathname)
      .replace(/^\/+|\/+$/g, "")
      .split("/")
    if (host !== "youtu.be") {
      if (parts.length <= 2 && handle.test(parts[0])) return { kind: "channel", value: parts[0] }
      if (parts[0] === "channel" && /^UC[\w-]{22}$/.test(parts[1] ?? ""))
        return { kind: "channel", value: parts[1] }
      const list = url.searchParams.get("list") ?? ""
      if (parts[0] === "playlist" && /^[\w-]{10,80}$/.test(list)) return { kind: "playlist", value: list }
    }
    const video = videoId(text)
    return video ? { kind: "video", value: video, start: linkStart(url.href) ?? 0 } : null
  } catch {
    return null
  }
}

export function momentTime(ms: number): string {
  const fraction = String(ms % 1000)
    .padStart(3, "0")
    .replace(/0+$/, "")
  return clock(ms) + (fraction ? "." + fraction : "")
}

export function recentMoment(seconds: number) {
  const end = Math.floor(seconds * 1000)
  if (!Number.isFinite(end) || end < MIN_MOMENT_MS || end > 43_200_000) return null
  return { start: momentTime(Math.max(0, end - 8000)), end: momentTime(end) }
}

export type SubtitleLine = { start: string; end: string; japanese: string }

// Read SRT and WebVTT locally. Only a line the learner saves goes to Sorami.
export function subtitleLines(raw: string): SubtitleLine[] {
  const lines: SubtitleLine[] = []
  const seen = new Set<string>()
  for (const block of raw.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/)) {
    const rows = block.trim().split("\n")
    if (/^(NOTE|WEBVTT|STYLE|REGION)\b/.test(rows[0])) continue
    const i = rows[0].includes("-->") ? 0 : 1
    const times = /^((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d+:)?\d{2}:\d{2}[.,]\d{3})(?:\s|$)/.exec(
      rows[i]?.trim() ?? "",
    )
    if (!times) continue
    const start = parseTime(times[1].replace(",", "."))
    const end = parseTime(times[2].replace(",", "."))
    if (
      start === null ||
      end === null ||
      !Number.isSafeInteger(end) ||
      start > 43_200_000 ||
      end - start < MIN_MOMENT_MS ||
      end - start > MAX_MOMENT_MS
    )
      continue
    const japanese = rows
      .slice(i + 1)
      .join(" ")
      .replace(/<rt\b[^>]*>[^<]*<\/rt>/gi, "")
      .replace(/<[^>]*>/g, "")
      .trim()
    if (
      !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(japanese) ||
      /[<>]/.test(japanese) ||
      japanese.length > 300 ||
      seen.has(japanese)
    )
      continue
    seen.add(japanese)
    lines.push({ start: momentTime(start), end: momentTime(end), japanese })
  }
  return lines
}
