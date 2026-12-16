# Addendum: Go or Rust behind TanStack Start, and the Jellyfin media service

Research addendum to [assessment.md](./assessment.md) and [services.md](./services.md), checked against `6f0b5f4` and official sources on 12 December 2026. Hermes owns the Jellyfin extension. This document defines only what Sorami must provide for it. Nothing was called live and no paid APIs were used.

## Verdict

**Stay on Go.** Both Next.js and TanStack Start use React. A switch changes routing, rendering and the JavaScript server layer. The Go API can stay in place. Build media as a small Go service. Rust becomes an option only for a single component, and only if that component fails the measurements below.

| Criterion | Go (stay) | Rust (switch) |
| --- | --- | --- |
| Code Ali can read | About 15.4k lines of Go already: Fiber, GORM, Goose and [Clerk middleware](../../lang-portal/internal/server/auth_middleware.go). Media reuses all of it. | Rewrite or bridge everything. Clerk lists Rust only under [community-maintained SDKs](https://clerk.com/docs) (`clerk-rs`). [Go has a Clerk quickstart](https://clerk.com/docs/go/getting-started/quickstart). |
| Speed that users feel | The network, Jellyfin transcoding and transcription are likely bottlenecks. Profile them before optimizing. | Faster CPU work doesn't shorten waits on network or provider I/O. |
| Effect of moving to TanStack Start | None. [Start is stable](https://tanstack.com/start/latest/docs). Its server functions replace Next route handlers, and Go keeps the data. | None. |

## Minimum credible boundary

```
Jellyfin → signed-in extension ──(Clerk JWT)──▶ media (Go) ──▶ Postgres (new media_* tables)
Browser (Start) ──(Clerk JWT)──▶ media (Go)            │
                                 lang-portal (Go) ◀────┘ save word → existing words/favorites/review
                                 media ──(opt-in job)──▶ OpenAI transcription
```

- **media (new Go binary, same module, own deployment).** It owns linked servers, per-user media item references, cues (`start_ms`, `end_ms`, `text`, `lang`, `source = caption | asr`), transcription jobs and consent. It has its own deployment because it fails, costs and scales differently from the study loop. A failed import or job must leave flashcards working ([services.md](./services.md#keep-optional-services-outside-the-critical-path)).
- **lang-portal keeps vocabulary and SRS.** "Save word" writes through lang-portal's existing word, favorite and review paths and adds a source reference (item and cue). Don't create a second review scheduler.
- **Sorami never stores or proxies video.** Replay seeks the user's own Jellyfin player to `start_ms` of the chosen cue. Sorami stores cue text and timestamps only.
- **Push, not pull (recommended).** The extension sends caption text and, after opt-in, audio chunks to Sorami. Sorami then never needs network access to the user's Jellyfin server and never holds a Jellyfin credential.
  - **If you choose pull:** store a per-user Jellyfin access token from `/Users/AuthenticateByName` or Quick Connect, never an admin key. In the [12.4.0 OpenAPI spec](https://api.jellyfin.org/openapi/jellyfin-openapi-stable.json), `/Auth/Keys` requires elevation, so API keys are admin-level.
  - **Auth caveat:** the same spec declares no security on `/Videos/{id}/{mediaSourceId}/Subtitles/{index}/Stream.{format}`. Test whether the server enforces auth there rather than relying on the spec.
  - **Jellyfin 12:** [it disables legacy authorization](https://github.com/jellyfin/jellyfin/releases/tag/v12.0), so use the `Authorization: MediaBrowser … Token="…"` header.
- **Schema changes go in new Goose migrations.** Existing migrations stay untouched.

## Captions first, transcription by explicit opt-in

1. **Prefer existing Japanese captions.** The extension sends Japanese text subtitle tracks (SRT, ASS or VTT) with their timestamps. Image-based subtitles (PGS, VobSub) have no text, so treat them as missing.
2. **If captions are missing, show an opt-in screen** for each item, with an estimated price and a statement that the audio goes to OpenAI. There is no default and no bulk "transcribe library".
3. **Keep timing independent of provider changes.** Put the transcription provider behind one interface. Preserve the audio start offset for every clip. Prefer timestamps from a supported response format, and verify them against a known fixture. Where only text is available, use local speech boundaries for approximate line times. Never label these as word-level timings. Test with overlapping dialogue, long pauses and background music. Check the current [speech-to-text guide](https://developers.openai.com/api/docs/guides/speech-to-text) and [model availability](https://developers.openai.com/api/docs/deprecations) before release.
4. **Bound retries and cost.** Check the current file limit before upload. Split long media into bounded audio-only clips, persist job status by owner, media revision, time range and language, and deduplicate concurrent jobs. If a provider response is lost, reconcile the previous attempt before retrying it. Local job keys alone cannot guarantee single billing.

## Cost

Use the [price of the configured transcription model](https://developers.openai.com/api/docs/pricing) and the requested clip duration to show the user an estimate before confirmation. Show the list price unless verified account-specific credits apply. Enforce a monthly server-side budget by user, reserve time before queueing and reconcile completed work. Existing captions require no transcription call.

## Privacy and ownership

- **Library access.** Process only material the learner has permission to use. Scope cues to that learner, including on shared servers.
- **Provider disclosure.** Explain where the clip goes before sending it. Verify the account and endpoint against the provider’s [current data controls](https://developers.openai.com/api/docs/guides/your-data) before making retention or training claims.
- **Delete audio** after the job succeeds or fails terminally. Never log cue text, audio or Jellyfin URLs.
- **Unlinking a server or deleting the account** removes its items, cues, jobs and credentials. Saved words stay, with their source reference set to null.

## Per-user Clerk authorization

- **Browser requests to media** use the same Clerk verification and `users.clerk_id` mapping as lang-portal. Use the same issuer, JWKS cache and `authorizedParties`, and reject tokens whose `sts` is `pending` ([Clerk manual verification](https://clerk.com/docs/guides/sessions/manual-jwt-verification)). Fail closed, with no development fallback user.
- **Every query filters by the local `user_id`.** Ownership is checked on each item, cue and job, including the cue ID sent with "save word".
- **Import through a signed-in Sorami client.** Keep the Jellyfin or media provider credential separate from Sorami identity. A signed-in client supplies a Clerk bearer token for each request to the Sorami service. A server-only extension can prepare a clip locally for an authenticated client to submit. The server enqueues work under the verified owner. A Jellyfin login, a link ID or a shared key never substitutes for Clerk verification. Keep the OpenAI key server-side.
- **Contract tests:** missing, expired and foreign JWTs; a revoked link; user B reading user A's cue; a replayed job.

## Measurements that decide whether any part needs Rust

Run on a fixed fixture, such as one 24-minute episode with ASS and SRT tracks and one without captions. Profile with `pprof` and fix in Go first.

| Measure | Budget (proposal) | What failing means |
| --- | --- | --- |
| Caption import, parse and store, p95 | < 500 ms per episode | Look at Go parsing or SQL first |
| Japanese tokenization and dictionary lookup per episode (CPU and RSS) | < 200 ms, < 150 MB | **The only plausible Rust candidate.** Replace that one component with a Rust tokenizer, not the service. |
| Cue lookup API p95 at expected concurrency | < 50 ms | Indexes or caching, not language |
| Transcription job wall time and retry rate | Report only | Provider-bound, so Rust doesn't help |
| media pod memory at idle and at peak | Fits the current k3s node | Tune first |

If every row stays within budget, the decision is made: **all Go.**
