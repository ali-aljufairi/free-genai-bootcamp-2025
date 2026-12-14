"use client"

import { useState } from "react"
import { Check, Copy, LoaderCircle } from "lucide-react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useApiClient } from "@/hooks/useApiClient"
import { createApiService } from "@/services/api"
import type { MediaLink, MediaLinks, NewMediaLink } from "@/types/api"

// Where Jellyfin finds the Sorami plugin once a release is published.
export const PLUGIN_REPOSITORY =
  "https://github.com/ali-aljufairi/sorami/releases/download/jellyfin-plugin-repo/manifest.json"

const control = "mt-1 block h-11 w-full min-w-0 rounded-sm border border-border bg-background px-3"
const code = "block min-w-0 flex-1 truncate rounded-sm border border-border bg-muted px-3 py-2 text-sm"
const square = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border border-border"

const stamp: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }

function synced(link: MediaLink) {
  if (!link.last_sync_at) return "Not synced yet"
  const when = new Date(link.last_sync_at).toLocaleString(undefined, stamp)
  const where = link.media_origin ? " from " + link.media_origin.replace(/^https:\/\//, "") : ""
  return `${link.clips} ${link.clips === 1 ? "clip" : "clips"}, last synced ${when}${where}`
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="min-w-0">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <div className="mt-1 flex min-w-0 items-center gap-2">
        <code className={code + " ph-no-capture"} data-sentry-mask>
          {value}
        </code>
        <button
          type="button"
          className={square}
          aria-label={`Copy ${label.toLowerCase()}`}
          onClick={() => {
            void navigator.clipboard?.writeText(value).then(() => setCopied(true))
          }}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </button>
      </div>
    </div>
  )
}

function CloudTranscription({ link, userId }: { link: MediaLink; userId: string }) {
  const api = createApiService(useApiClient())
  const cache = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const change = useMutation({
    mutationFn: (enabled: boolean) => api.clips.transcription(link.id, enabled),
    onSuccess: async (result) => {
      setConfirm(false)
      const queryKey = ["clips", userId, "links"]
      cache.setQueryData<MediaLinks>(
        queryKey,
        (current) =>
          current && {
            ...current,
            links: current.links.map((row) => (row.id === link.id ? { ...row, ...result } : row)),
          },
      )
      await cache.invalidateQueries({ queryKey })
    },
  })

  return (
    <div className="w-full text-sm" role="group" aria-label={"Cloud transcription for " + link.name}>
      <div className="flex flex-wrap items-center gap-x-4">
        <span role="status">Cloud transcription {link.cloud_transcription ? "on" : "off"}</span>
        {!confirm && (
          <button
            type="button"
            className="min-h-11 font-medium text-primary underline"
            disabled={change.isPending}
            onClick={() => (link.cloud_transcription ? change.mutate(false) : setConfirm(true))}
          >
            {link.cloud_transcription ? "Turn off" : "Review and enable"}
          </button>
        )}
      </div>
      {confirm && (
        <div className="mt-2 space-y-1">
          <p>
            Allow the Jellyfin plugin to send up to 30 seconds of audio per request to Sorami and Groq for
            Japanese transcription? This requires Basic or Pro. Sorami saves the selected lines and timings.
            Automated text may contain mistakes.
          </p>
          <p>
            Also choose Sorami Cloud in the plugin. You can turn this off here at any time to stop new
            requests.
          </p>
          <div className="flex flex-wrap gap-x-5">
            <button
              type="button"
              disabled={change.isPending}
              className="min-h-11 font-medium text-primary underline"
              onClick={() => change.mutate(true)}
            >
              Allow cloud transcription
            </button>
            <button
              type="button"
              disabled={change.isPending}
              className="min-h-11 underline"
              onClick={() => {
                change.reset()
                setConfirm(false)
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {change.isError && (
        <p role="alert">Couldn’t change cloud transcription. Check your connection and plan.</p>
      )}
    </div>
  )
}

function Setup({ made, onDone }: { made: NewMediaLink; onDone: () => void }) {
  const origin = typeof window === "undefined" ? "" : window.location.origin
  return (
    <section className="space-y-4 rounded-sm border border-border p-4" aria-labelledby="link-ready">
      <h3 id="link-ready" className="text-lg font-semibold">
        {made.link.name} is ready to connect
      </h3>
      <p className="text-muted-foreground">
        Copy the token now. Sorami shows it only once. If you lose it, remove this server and link it again.
      </p>
      <CopyField label="Link token" value={made.token} />
      <ol className="list-decimal space-y-3 pl-5 text-sm">
        <li className="space-y-2">
          <p>In Jellyfin, open Dashboard, then Plugins, then Repositories, and add this repository.</p>
          <CopyField label="Plugin repository" value={PLUGIN_REPOSITORY} />
        </li>
        <li>Install Sorami from the plugin catalog and restart Jellyfin.</li>
        <li className="space-y-2">
          <p>
            Open the Sorami plugin settings. Paste this Sorami address and the link token. Use your Jellyfin
            HTTPS address without /web for playback. Select only the libraries you want to share with this
            account.
          </p>
          {origin ? <CopyField label="Sorami address" value={origin} /> : null}
        </li>
        <li>
          For missing subtitles, set up the private speech service on your Jellyfin host or opt in to cloud
          transcription on both sides. Transcription starts off.
        </li>
        <li>Run the Sorami clip sync task once, or wait for its daily run.</li>
      </ol>
      <button type="button" className="action" onClick={onDone}>
        Done
      </button>
    </section>
  )
}

export function MediaServers({ userId }: { userId: string }) {
  const api = createApiService(useApiClient())
  const cache = useQueryClient()
  const [name, setName] = useState("My Jellyfin")
  const [made, setMade] = useState<NewMediaLink | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)
  const key = ["clips", userId, "links"]

  const links = useQuery({ queryKey: key, queryFn: api.clips.links, retry: false })
  const create = useMutation({
    mutationFn: (value: string) => api.clips.link(value),
    retry: false,
    gcTime: 0,
    onSuccess: (next) => {
      setMade(next)
      void cache.invalidateQueries({ queryKey: key })
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.clips.unlink(id),
    retry: false,
    onSuccess: () => {
      setRemoving(null)
      void cache.invalidateQueries({ queryKey: ["clips", userId] })
    },
  })

  const list = links.data?.links ?? []
  const full = list.length >= (links.data?.max ?? 5)

  return (
    <section className="max-w-2xl space-y-4 border-t border-border py-6" aria-labelledby="media-servers">
      <div className="space-y-1">
        <h2 id="media-servers" className="text-xl font-semibold">
          Your media servers
        </h2>
        <p className="text-muted-foreground">
          The Jellyfin plugin uses Japanese subtitles first. For episodes without them, choose Private
          transcription in the plugin to keep audio at home, or enable Sorami Cloud here and in Jellyfin.
          Video stays on your server. Sorami saves lines, show details, timings and links. Private servers
          work when this device can reach Jellyfin over HTTPS, including through Tailscale.
        </p>
      </div>
      {links.isLoading ? (
        <p role="status">Loading your media servers…</p>
      ) : links.isError ? (
        <p role="alert">Couldn’t load your media servers. Check your connection and try again.</p>
      ) : (
        <ul className="divide-y divide-border">
          {list.map((link) => (
            <li key={link.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{link.name}</p>
                <p className="truncate text-sm text-muted-foreground">{synced(link)}</p>
              </div>
              {removing === link.id ? (
                <span className="flex items-center gap-3">
                  <button
                    type="button"
                    className="min-h-11 font-medium text-destructive underline"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(link.id)}
                  >
                    Remove server and its clips
                  </button>
                  <button type="button" className="min-h-11 underline" onClick={() => setRemoving(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="min-h-11 underline" onClick={() => setRemoving(link.id)}>
                  Remove
                </button>
              )}
              <CloudTranscription key={userId + "-" + link.id} link={link} userId={userId} />
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <p role="alert">Couldn’t remove that server. Try again.</p>}
      {made ? (
        <Setup
          made={made}
          onDone={() => {
            setMade(null)
            create.reset()
            void cache.invalidateQueries({ queryKey: ["clips", userId] })
          }}
        />
      ) : full ? (
        <p className="text-sm text-muted-foreground">You’ve linked as many servers as Sorami allows.</p>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!create.isPending && name.trim()) create.mutate(name.trim())
          }}
        >
          <label className="block min-w-0 flex-1 text-sm font-medium text-muted-foreground">
            Server name
            <input
              className={control}
              value={name}
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <button type="submit" className="action" disabled={create.isPending || !name.trim()}>
            {create.isPending ? <LoaderCircle className="size-4 animate-spin" /> : null}
            <span>Link a server</span>
          </button>
          {create.isError && (
            <p role="alert" className="w-full">
              {create.error.message || "Couldn’t link the server. Try again."}
            </p>
          )}
        </form>
      )}
    </section>
  )
}
