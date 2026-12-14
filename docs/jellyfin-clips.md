# Clips from Jellyfin

Sorami can quiz a learner on short clips cut from their own Jellyfin library. The clips
stay on the learner's server. Sorami stores subtitle lines, titles, timings and links.
A Jellyfin administrator chooses the libraries for one linked Sorami account per plugin installation.

## Flow

1. On `/study/clips` the learner links a media server. Sorami stores a `media_links`
   row with the SHA-256 of a random `smc_` token and shows the token once. A learner can
   link up to five servers and remove one at any time, which also removes its clips and
   their quiz progress.
2. The [Jellyfin plugin](../integrations/jellyfin/README.md) reads selected libraries for items with a Japanese
   text subtitle track, cuts short MP4 clips and posters with Jellyfin's ffmpeg, and
   serves them from `/Sorami/Clips/` on that server.
3. The plugin posts the clip list to the public route `POST /api/media-clips/sync` with
   the token as a bearer token. The Next.js route forwards it to the API's
   `POST /api/internal/media-clips/sync`, which resolves the token to the link and the
   learner. With `complete: true`, that link's clips missing from the list are removed.
4. The learner can identify a spoken line, fill a gap,
   or choose its meaning. Answers feed the usual spaced repetition progress as
   `clip_question` items.

## Playback from a private network

The plugin sends metadata out to Sorami. Only the learner’s browser needs a route
to the private Jellyfin HTTPS address. The API never connects to that address.
Open **Study → Clips** from a device on the home network or VPN.

A quiz stores a clip ID. When the learner opens a question or expands a replay,
the browser requests `GET /api/langportal/clips/:id/playback`. The Clerk-protected
API checks the learner owns both the clip and the link and returns separate
five-minute URLs for video and poster. Closing a replay unmounts the player.
**Retry clip** requests fresh URLs without restarting the quiz.

The plugin and API calculate HMAC-SHA256 over the UTF-8 string
`sorami-playback-v1\n<filename>\n<unix-expiry-seconds>` with the 32-byte SHA-256
digest of the link token as key. Treat the digest as secret. The plugin checks
the signature and expiry on every GET and HEAD before accessing files.
Unsigned requests return 404. Keep signed links and query strings out of proxy
logs. Unlinking stops new links. Already issued links work until they expire
unless the plugin token changes.

## Rollout

Apply the new [media migration](../lang-portal/internal/database/migrations/00045_media_clips.sql)
with the matching API before enabling the frontend and plugin. Reserve versions
42–44 for the other study migrations and apply pending earlier migrations first.
Keep `/api/internal/*` private. Allow sync bodies up to 4 MiB at the frontend
ingress. The plugin release is a separate manual action.

## Rules

- The sync routes accept only a link token, never a browser session, and reject any
  request with an `Origin` header.
- Each sync names a `media_origin` (an https origin). Each clip and poster must use that origin and its matching
  `/Sorami/Clips/<id>.mp4` or `.jpg` path without a query string or fragment. Clips play straight from the learner's server, so the content security
  policy allows `https:` for media and images.
- One link syncs at most once every 10 seconds (429 with `Retry-After`), and keeps at
  most 3,000 clips (413).
- No environment variables are needed.

## Sync payload

```json
{
  "source": "jellyfin",
  "complete": true,
  "media_origin": "https://jellyfin.example.net",
  "clips": [
    {
      "external_id": "3f9a0c1d2e4b5a690c1d2e4b",
      "source_item_id": "a1b2c3",
      "series": "Detective Conan",
      "title": "The Case of …",
      "season": 34,
      "episode": 8,
      "start_ms": 61200,
      "end_ms": 64100,
      "japanese": "怪盗キッドが現れた。",
      "english": "Kaito Kid has appeared.",
      "media_url": "https://jellyfin.example.net/Sorami/Clips/3f9a0c1d2e4b5a690c1d2e4b.mp4",
      "poster_url": "https://jellyfin.example.net/Sorami/Clips/3f9a0c1d2e4b5a690c1d2e4b.jpg"
    }
  ]
}
```

Limits: 3,000 clips per sync, clips up to 30 seconds, series and title up to 200
characters, Japanese line up to 300, English line up to 500, ids are 16 to 64 lowercase
hex characters. Text fields may not contain `<` or `>`.

## YouTube moments

Learners can also save a moment from any YouTube video on the clips page: a link, a start
and end time (half a second to 30 seconds apart), the Japanese line they hear and an
optional English meaning and collection name. Sorami stores only those details; the quiz
plays the moment in YouTube's privacy-enhanced player (`www.youtube-nocookie.com/embed`),
so nothing is downloaded or copied. Each learner can save up to 500 moments.

- API: `GET`, `POST /api/langportal/clips/moments` and `DELETE /api/langportal/clips/moments/:id`.
- Moments live in `media_clips` with `source = 'youtube'` and no link, so removing or
  syncing a Jellyfin server never touches them.
- The CSP allows `https://www.youtube-nocookie.com` in `frame-src` and nothing else new.

## Other sources

- YouTube subtitles: the Data API gives caption tracks only to the video's owner, so Sorami
  cannot pull subtitles for other people's videos. Learners type the line in a moment
  instead, and videos downloaded into Jellyfin with their subtitles work through the
  plugin like any other item.
- Netflix: its terms forbid scraping and extracting content, and streams are DRM
  protected, so there is no automatic integration.
