# Clips from Jellyfin

Sorami can quiz a learner on short clips cut from their own Jellyfin library. The
clips stay on the homelab. Sorami stores only the subtitle lines, timings and links.

## Flow

1. The `jellyfin-clips` service in the homelab repository reads episodes that have a
   Japanese text subtitle track, picks clear lines, cuts a short MP4 and a poster for
   each, and serves them from one private origin on the tailnet.
2. It posts the clip list to `POST /api/internal/media-clips/sync` with a bearer token.
   With `complete: true`, clips missing from the list are removed for that owner.
3. The owner opens `/study/clips` and practises three kinds of question: which line
   they hear, fill the gap, and what the line means. Answers feed the usual spaced
   repetition progress as `clip_question` items.

## Configuration

API (`lang-portal`). Leave all three unset to turn the sync endpoint off; it then answers 404.

| Variable | Meaning |
| --- | --- |
| `MEDIA_CLIP_SYNC_TOKEN` or `MEDIA_CLIP_SYNC_TOKEN_FILE` | Shared secret, at least 32 characters. Prefer the file form with a mounted secret. |
| `MEDIA_CLIP_SYNC_OWNER` | Clerk user id of the learner who owns the clips. They must have signed in to Sorami once. |
| `MEDIA_CLIP_MEDIA_ORIGIN` | The only `https://` origin clip and poster links may use. |

Frontend: `MEDIA_CLIPS_ORIGIN` adds the same origin to `media-src` and `img-src` in the
content security policy.

The sync endpoint rejects browser requests (any `Origin` header). Expose it only on the
private network the homelab uses, never through the public ingress.

## Sync payload

```json
{
  "source": "jellyfin",
  "complete": true,
  "clips": [
    {
      "external_id": "3f9a0c1d2e4b5a69",
      "source_item_id": "a1b2c3",
      "series": "Detective Conan",
      "title": "The Case of …",
      "season": 34,
      "episode": 8,
      "start_ms": 61200,
      "end_ms": 64100,
      "japanese": "怪盗キッドが現れた。",
      "english": "Kaito Kid has appeared.",
      "media_url": "https://clips.example.ts.net/a1b2c3/3f9a0c1d2e4b5a69.mp4",
      "poster_url": "https://clips.example.ts.net/a1b2c3/3f9a0c1d2e4b5a69.jpg"
    }
  ]
}
```

Limits: 5,000 clips per sync, clips up to 30 seconds, Japanese line up to 300 characters,
English line up to 500, ids are 16 to 64 lowercase hex characters.
