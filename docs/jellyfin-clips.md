# Clips from Jellyfin

Sorami can quiz a learner on short clips cut from their own Jellyfin library. The clips
stay on the learner's server. Sorami stores only the subtitle lines, timings and links.
Any learner can link any Jellyfin server; nothing is tied to one homelab.

## Flow

1. On `/study/clips` the learner links a media server. Sorami stores a `media_links`
   row with the SHA-256 of a random `smc_` token and shows the token once. A learner can
   link up to five servers and remove one at any time, which also removes its clips and
   their quiz progress.
2. The Sorami plugin for Jellyfin (`integrations/jellyfin`) reads items with a Japanese
   text subtitle track, cuts short MP4 clips and posters with Jellyfin's ffmpeg, and
   serves them from `/Sorami/Clips/` on that server.
3. The plugin posts the clip list to the public route `POST /api/media-clips/sync` with
   the token as a bearer token. The Next.js route forwards it to the API's
   `POST /api/internal/media-clips/sync`, which resolves the token to the link and the
   learner. With `complete: true`, that link's clips missing from the list are removed.
4. The learner practises three kinds of question: which line they hear, fill the gap,
   and what the line means. Answers feed the usual spaced repetition progress as
   `clip_question` items.

## Rules

- The sync routes accept only a link token, never a browser session, and reject any
  request with an `Origin` header.
- Each sync names a `media_origin` (an https origin). Every clip and poster link must
  be on it. Clips play straight from the learner's server, so the content security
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
