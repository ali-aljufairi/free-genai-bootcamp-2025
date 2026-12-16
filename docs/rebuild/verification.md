# Sorami verification and release notes

The [baseline](feature-parity.md) comes from main at `6f0b5f4`. The [pull request workflow](../../.github/workflows/verify-sorami.yml) runs the offline checks without access to production credentials.

## Repeat the checks

Use a clean copy without private environment files. Install Node 24.24.0, pnpm 10.19.0, Go 1.24 or later with cgo, Docker and uv. Install dependencies and browser binaries before running the offline tests. In lang-portal/frontend run the following commands. The Clerk identifiers below refer to a fictitious .example domain. Never release this test build.

```sh
pnpm install --frozen-lockfile --strict-peer-dependencies
pnpm exec playwright install chromium
pnpm format:check
pnpm lint
pnpm test:offline
NEXT_TELEMETRY_DISABLED=1 PLT_SERVER_LOGGER_LEVEL=info PLT_NEXT_WORKERS=1 PORT=3000 \
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_Y2xlcmsuc29yYW1pLmV4YW1wbGUk \
CLERK_SECRET_KEY=sk_live_fixture_placeholder pnpm build:k8s
pnpm exec tsc --noEmit --incremental false
pnpm test:browser
```

The local run passed strict TypeScript, Oxfmt, Oxlint, the Watt production build, 72 Node tests and 166 Chromium test entries. Chromium reported 13 public checks, 152 signed-in scenarios and one signed-in parent test. The Go build, vet, PostgreSQL checks and race checks on seven packages passed. Ruff lint and formatting checks passed across both Python services, along with 8 planner and 39 handwriting and authentication tests. The four Compose configurations passed syntax and configuration checks with empty environment files and synthetic settings. These checks run independently of publication and rollout.

The static checker covers the original 29 page patterns, 18 Next handlers and 30 HTTP method exports. It also checks the ten study activities, seven tutor modes, legacy study links and selected payloads. It cannot prove live behavior.

The public tests launch the production build on loopback and block external browser traffic. They check SEO metadata, public and private boundaries, lesson audio, the six introductory lessons, the tour, navigation and mobile layout. The [signed-in scenarios](../../lang-portal/frontend/tests/signed-in/README.md) exercise actual React screens and study logic with simulated Clerk, API transport, billing and routing. A separate [Clerk suite](../../lang-portal/frontend/tests/README.md) requires a development instance. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` for a locally installed Chromium binary.

From the repository root run the backend suites.

```sh
docker pull postgres:17-alpine
bash scripts/test-portal.sh
uv sync --project agent --frozen --no-dev
uv sync --project writing-practice --frozen --no-dev
bash scripts/test-python.sh
```

The [Go runner](../../scripts/test-portal.sh) builds, vets and tests the portal with temporary PostgreSQL instances on loopback. It exercises two learners, access checks, saved question IDs, duplicate submissions, review eligibility, search and groups. The [Python runner](../../scripts/test-python.sh) uses temporary working directories with network connections blocked. It covers token checks, handwriting, provider request formatting and email outcomes. No offline testing command needs a live account, learner database, paid provider key or email recipient.

## Development sign-in and activity checks

The [opt-in learner test](../../lang-portal/frontend/tests/learner.spec.ts) ran in Chromium with real Clerk development sessions and synthetic Pro metadata. A local Next server forwarded verified sessions to Go, a disposable PostgreSQL 17 database with pgvector, and the Python handwriting service. All five signed-out Clerk checks and the authenticated journey passed. The [test instructions](../../lang-portal/frontend/tests/README.md) explain how to repeat it.

All ten activity screens opened. Vocabulary, kanji, grammar and reading saved results that matched dashboard history after reload. The reading quiz now uses the Japanese source and skips prompts without readable Japanese text. In this bundle 1,586 of 1,618 reading records qualified. The importer retains a single question per source record even when multiple questions are present. Existing course question IDs were preserved.

The database seeder now refreshes the Word Builder materialized view after import. The initial seed had 8,759 word–kanji links after the refresh. The browser formed and saved a word at each JLPT level and replaced an N5 board. An isolated PostgreSQL test covered two learners, refresh, duplicate answers and retried submissions.

## Jellyfin rollout checks

The website and API handle clip sync independently of the Jellyfin plugin release. Check that the API has applied migrations 00045 and 00046 for clips and transcription and 00055 for transcript review. Use a synthetic invalid token for the following deployment checks. Do not use a learner’s link token.

- POST to `/api/media-clips/sync` with `Authorization: Bearer smc_x` and expect 401. Add a browser Origin header and expect 403.
- Send exactly 4 MiB of JSON (an empty object padded with spaces) to the same endpoint with a synthetic token consisting of `smc_` and 43 zeros. The expected 401 for an invalid link token comes from the API after the frontend has read and forwarded the body. Check that no 413 or proxy error occurs.
- The ingress sends external traffic for `/api/internal/media-clips/sync` to the frontend. An anonymous POST should receive the frontend’s sign-in error.
- With two test learners and an authorized private server, link the server for the first learner. Verify that only that learner sees its clips. Play a clip on phone and desktop. Confirm an automatic transcript only after checking its audio. Verify the next sync preserves the correction.

## Ask Mochi and navigation

On desktop the Mochi mark sits at the top of the sidebar. Hover or move keyboard focus into the narrow rail to reveal labels without moving the lesson. Select the button beside Sorami to keep the panel open. Each section starts closed and opens in place. On phones the sidebar gives way to the bottom dock.

Signed-in learners can open Mochi from the floating cat in the lower-right corner or press Command or Control + Shift + M. The panel retains an unsent draft when closed or when navigation collapses. New chat clears it. On mobile, the cat sits at the right edge of the dock. Learners can pin three activities. The next three distinct activities they opened appear under Recent. Pins, visits, sidebar state and sound settings are scoped to the current account in this browser. A shortcut to a session-based activity creates a fresh session ID. Opening an activity has no effect on its score.

Open the wardrobe from Today or the shirt button in Mochi’s floating window. Learners earn one point per graded answer plus one per correct answer in saved vocabulary, kanji, grammar and reading sets. Each accepted Word Builder word earns two points. A completed session can earn points once. The wardrobe previews locked accessories, preserves earned items and saves outfits to the active learner’s account.

The four locally synthesized cues distinguish correct, wrong, retry and completion. Japanese pronunciation has priority. A failed network request does not play an incorrect-answer sound.

Find a page works locally for signed-in learners. It offers shortcuts and searches the same approved destinations as the assistant. For example, searching for “daily” opens Learning preferences. The server and client both restrict destination links, and the learner chooses whether to follow them.

Sending a message to Ask Mochi requires the same paid study access as the Chat tutor. It streams from the [OpenAI Responses API](https://developers.openai.com/api/docs/guides/streaming-responses) using server-selected GPT-4.1 mini with storage disabled. Each turn can use at most three sequential [tool calls](https://developers.openai.com/api/docs/guides/function-calling). The server validates arguments and constructs the destination links. Sharing the current exercise is opt-in for each question. Keep names, account identifiers, email, audio and answer keys out of automatic page context.

Each new question includes the current page or Settings section, navigation layout and up to three pinned and three recent activity types, plus the authenticated learner’s JLPT level, daily review target, translation preference and preferred language when available. On request, Mochi can check reviews due, reviews completed today, the streak, study days, recent completed activities, saved scores, dictionary and grammar entries, and matching personal saved words. The saved-word query checks every personal group and omits group names, IDs and other learners’ records. The server returns an explicit exact-match flag. Missing progress remains unknown. The latest context, destinations and new tools were verified with simulated model replies and isolated data.

An earlier local check used a disposable Clerk development account with Pro metadata. Real OpenAI requests asked about progress and looked up 空 from a shared N5 exercise. A repeat check confirmed an English explanation and links to the first hiragana lesson, personal progress and dictionary results. These checks can use API credit and are excluded from the offline suites. They do not establish teaching quality across a course.

## Page speed and signed-in navigation

Measure the dashboard, Study, Review, Clips, Kanji and Settings on a production build. Record a first click soon after startup separately from switches after links have been visible. For each switch, time the click through the first frame with the destination heading. For Clips, also wait for Start clips to be enabled for a learner with a nonempty library. A heading alone can appear while setup data is still loading.

Use the frontend’s public `/health` endpoint for Kubernetes probes so routine checks avoid rendering the homepage. Check the homepage and signed-in flows separately after deployment.

On a fresh Go rollout, measure time to readiness separately from the first grammar explanation with furigana enabled. The embedded dictionary loads before the API starts listening. The dashboard loads the PostgreSQL time zone names once per API process. Check that a learner’s time zone change is reflected on the next dashboard request and that an invalid zone still falls back to UTC.

Use the Sentry distribution `sorami.page_data_ready` to investigate the 600 ms budget. Group by `page` and `kind`, then inspect the median, p95 and share with `over_budget=true`. For a first visit the clock starts at the document time origin. For a client transition it starts at the Next router callback. The sample finishes after Clerk’s `useAuth` resolves, pending active queries settle and the browser has a paint opportunity. The full browser session can become available later. Background refreshes and inactive prefetches do not count. Switching to another tab cancels the pending sample. The page labels omit search strings, fragments and session IDs.

For a direct signed-in visit, check that the server prepares account settings, plan and Mochi rewards in parallel before it renders the shell. Compare time to usable content as well as the first byte. The initial delivery deadline covers the session, token and page data. Allow 500 ms for `/dashboard` and 300 ms elsewhere. Give the plan up to 100 ms within that budget. Include it in the initial data if ready when the other reads settle. Otherwise the same verified request can finish in the private React stream within 1.5 seconds of starting the lookup. Study and Review also prepare quick stats. Clips prepares only the learner’s library counts and series titles in addition to the shared account data. Check for private, uncached responses, including signed-in `/study`. Verify that visitors, resource prefetches, Next.js route prefetches, client transitions and API calls skip this preparation. A browser can reuse an entire prefetched document without another request. A signed-in GET with both `Sec-Fetch-Mode: navigate` and `Sec-Fetch-Dest: document` should prepare the same sections as a reload, even with `Sec-Purpose: prefetch`. A resource prefetch with destination `empty` can also accept HTML and should skip preparation.

On `/dashboard`, check the initial HTML for the learner's review goal and activity. The Sentry attribute `dashboard_reads` counts the seven sections provided by up to six API calls. At seven, the browser should make no initial dashboard API requests. Quick stats with `include_calendar=1` reuses the streak calculation for the activity calendar. Check the separate calendar request with an older API or a missing or invalid calendar. Delay a section beyond the deadline and verify that the browser requests only missing data. Switch accounts and verify the previous dashboard never reappears. Valkey stores the shared dictionary size for one minute. Each learner's studied count must change immediately after new practice, including when Valkey is unavailable.

This measure can include an error screen. Pair it with error rates and verify the destination action in a browser. It does not measure media startup, same-path filter changes or the completion of a tutor response. Keep PostHog disabled in the production workflow.

For direct visits, compare `sorami.document_ttfb` (navigation start to the first response byte) with `sorami.page_data_ready`. The server reports its preparation time through `sorami.dashboard_prepare` or `sorami.learner_prepare`. For the latter, `shell_reads` counts the three shared sections. These intervals can overlap. Compare `sorami.shell_mounted`, `sorami.session_ready` (full browser session) and `sorami.chat_input_ready` (composer mount) against the same navigation origin. Verify the actual input in the browser. Compare cold and repeated visits separately. Check the first visit after an API rollout for duplicate account lookups, and verify that the API can serve concurrent reads within its PostgreSQL connection limit.

For document opens, group `sorami.page_data_ready` by `document_load` and `startup`. Compare `reload`, `navigate`, `history` and `prefetch` separately. The browser must report reuse of a navigational prefetch for the `prefetch` label. Browsers without this signal can include those visits in `navigate`. Missing or unsupported navigation types are `unknown`. A `session_timeout`, `token_timeout` or `read_timeout` indicates which stage hit the deadline. Compare these with `no_session`, `no_token`, `skipped` (no preparation requested) and `discarded` (the mounted account could not use the initial data). A `prepared` response can still be partial, so check the section counts too. With `pending_plan`, the initial data excluded an in-flight plan. Check that Chat remains gated until verification completes and that a successful result needs no browser request for the plan. After a minute of inactivity, compare the first and second opens separately. Confirm that a failed, interrupted, stale or expired result falls back to the authenticated API. Switch accounts while the answer is pending and confirm that it cannot change another learner’s access. Keep account details and raw URLs out of these labels.

For `/study/chat/[id]`, delay the plan response and load the page with an empty browser cache. The route should request the tutor code while the plan is pending. Confirm that the composer remains unavailable until paid access is verified. Repeat with a Free response and check that the pricing prompt appears without a composer. On a paid visit, compare `sorami.chat_input_ready` with `sorami.page_data_ready` and type into the field. A data timing alone cannot establish when typing works. Check the shared quiz and drawing routes separately to ensure they do not load the Chat composer.

### Cloudflare asset verification

After the frontend rollout completes, run the following from the region being tested with Node 24.24 or later. Set `DEPLOY_HOST` to the authorized cluster host. Check the deployed image digest before taking its asset list. The command sends only file names over SSH and makes anonymous HTTPS requests from the local machine.

```sh
set -o pipefail
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$DEPLOY_HOST" \
  'kubectl -n sorami exec deployment/lang-portal-frontend -- find .next/static/chunks .next/static/media -type f \( -name "*.js" -o -name "*.css" -o -name "*.woff2" \)' \
  | node lang-portal/frontend/scripts/warm-public-assets.mjs
```

`hit` counts existing cache hits and `warmed` counts misses or revalidations followed by a verified hit. Investigate any `unconfirmed` results. A successful run verifies only the Cloudflare edge reached from that location. Keep documents, account data, API responses, media and source maps out of this check. Repeat the page timings in Chrome separately.

### Browser checks

Check these requests in the browser network panel with a disposable learner.

- Open Library and check that free learners avoid paid catalog reads. For a paid learner, confirm that opening Vocabulary or Grammar reuses the list response. No individual grammar explanations should load until the learner targets a row.
- With furigana on, inspect Learning history and a grammar explanation. A valid inline reading batch should avoid a follow-up request to `/api/langportal/furigana`. Check that an older API without the batch still displays readings.
- Include the home page, free lessons, learning goals, and the tutor. Repeat with keyboard focus and a direct tap. For Chat, time through the appearance of the tutor mode control. Do not send a message.

- Recent activity includes optional `score` and `total` on completed graded items. The dashboard should display zero scores and avoid a second set of per-subject history requests.
- On Study, the browser can prepare the clip library summary and course list. Learners with paid study access can also reuse their group list. Opening Clips within the freshness window should reuse the summary. Preparing a route must never create a session, load a signed video, contact a media server, or start transcription.
- Verify that data saver skips speculative requests and navigation still works. Change accounts before opening Clips and check that the previous account’s library and groups are gone.
- Compare browser request durations with server spans for the same request. Record connection setup and the time to first byte separately. Keep tokens, private URLs, transcripts and learner data out of saved traces.

The signed-in Chromium tests simulate Clerk, the API and Next navigation. They check request counts, account switching and the setup controls. Use a production Next build to measure route requests and timing.

## Clips and learning history

The Go API reads `YOUTUBE_API_KEY` from its server environment for public channel and playlist discovery. Enable YouTube Data API v3 for that key. Keep it out of browser settings. Manual links still work without a key. Verify a public playlist with an embeddable video separately. The offline browser suite simulates the YouTube player, discovery, authentication, billing and learner data. It uses a local audio file to check play, pause, replay and fullscreen without contacting a media server.

Use two disposable learners to check that scoring a clip question updates the intended clip and dictionary word once, including after resubmission. Saved sessions populate Learning history. Counts cover 30 days and repeated mistakes are lifetime totals for words or kanji practiced during those days. The history view does not store page visits. The optional summary is off by default for each account in each browser. Check that both tutor requests omit the summary when disabled. When enabled, the server fetches only the current account’s totals and up to five terms. Check that no messages, media addresses, show titles or transcripts appear in the summary.

The authenticated furigana endpoint runs the bundled dictionary locally in the Go API. Verify that the runtime image includes the dictionary notice. No dictionary service key or additional migration is required.

## Invitation trials

A signed-in Free learner can redeem one code at [Pricing](https://sorami.aljufairi.org/pricing#trial) or Settings → Billing. Two calendar months of Pro begin at redemption, with the expiry calculated in UTC and displayed in the learner's local time. The code does not start a Clerk subscription, create a charge or renew. Ordinary billing determines access after expiry.

From `lang-portal`, `go run ./cmd/trial-codes -count 25 -out /absolute/private/path/codes.csv` writes a new private invitation file. This offline command only generates codes. Keep the CSV outside the repository. Use a private stream to insert the SHA-256 digest of each uppercase, hyphen-free code into `trial_codes.code_hash` as 32 bytes in one transaction. Confirm the batch count and that every grant is unused before sharing individual invitations. Never log the codes, pass them in links or upload the CSV to the server.

The disposable PostgreSQL tests cover concurrent claims, same-account retries, expiration at month boundaries, eligibility and account isolation. The browser tests simulate Clerk and the API. They cover the sign-in return path, form errors, successful access, switching accounts, an expired trial and a paid account.

### Local learner walkthrough

A separate integration run used a temporary Clerk development account, the Next.js site, the Go API and a disposable PostgreSQL 17 database with the Japanese curriculum. The learner started on Free with Grammar locked, followed the pricing sign-in link on a 390px screen, and redeemed one invitation. Billing and the API still showed Pro after a reload. The database contained one claim with exactly two calendar months of access and no recurring subscription.

The learner worked through onboarding, corrected a missed question and verified four practice scores on the dashboard after reloading. Follow-up checks covered all five Word Builder levels, a course exercise, reviewing cards, the calendar, a changed daily goal, learned grammar, command search, Mochi navigation and a saved outfit.

A second check saved a word and a kanji to three personal groups. After a reload each group was marked Saved. Removing one group left the other memberships intact. Removing the favorite enabled the star again. The [API regression test](../../lang-portal/internal/server/saved_words_test.go) uses two learners to check ownership. The [query test](../../lang-portal/internal/repositories/library_search_test.go) checks that each nonempty results page needs only one query for memberships.

The [authentication tests](../../lang-portal/frontend/tests/auth.spec.ts) ran against Clerk development. Both sign-in and sign-up displayed the Google and GitHub marks at 320px, 390px and 1366px in light and dark mode. The live public walkthrough covered the earlier deployed site. Production redemption, third-party OAuth consent, paid AI calls and checkout were outside the local walkthrough.

## Release sequence

For the schema 40 to 41 upgrade, follow the [guarded rollout checklist](../../scripts/sorami-release.md). The release job checks the existing image digests, verifies the backup, applies the schema and checks both services before importing invitation hashes. Keep the invitation CSV outside the repository.

1. Back up the learner database and rehearse on a staging copy. Apply Goose [00037](../../lang-portal/internal/database/migrations/00037_quiz_question_progress.sql), [00038](../../lang-portal/internal/database/migrations/00038_study_session_group.sql), [00039](../../lang-portal/internal/database/migrations/00039_refresh_word_builder.sql), [00040](../../lang-portal/internal/database/migrations/00040_mochi_rewards.sql) and [00041](../../lang-portal/internal/database/migrations/00041_trial_codes.sql) before updating the API. Version 41 adds the trial table used by every subscription check. Verify the API role can read and update the table before shifting traffic. Version 40 records earned points and outfits. Version 39 refreshes derived Word Builder data on existing installations. Preserve the new enum values and nullable column if rolling back the services. After a manual import with explicit group IDs, check the group sequence against the highest ID. An administrator can use the existing `fix_groups_sequence()` function while writes are paused if it is behind.
2. Verify Clerk issuer, JWKS, secret, user mapping and plan slugs with a free and a paid account. Configure the Python services with an HTTPS `CLERK_ISSUER` or canonical `CLERK_JWKS_URL`. Provide the issuer with a custom JWKS URL. Match any `CLERK_AUDIENCE` and `CLERK_AUTHORIZED_PARTIES` restrictions to the development or production instance. Review legacy subscription metadata before relying on it.
3. Deploy the updated Go API and Python services first. Confirm the authenticated `/api/langportal/subscription/plan` decision. Build the frontend with the correct public origin, Clerk publishable key and Vapi public key. Configure `GO_BACKEND_URL`, `AGENT_SERVICE_URL`, `WRITING_SERVICE_URL` and private credentials at runtime. Route agent, writing and generated quizzes through Next for the server-side plan check. The [manifest example](../../k8s/example.yaml) is a reference. Compare it to the private ingress before rolling out.
4. Ask Mochi and speech illustrations use OpenAI. The [deployment workflow](../../.github/workflows/lang-portal-frontend-deploy.yml) reads the Actions secret `SORAMI_OPENAI_API_KEY` and injects `OPENAI_API_KEY` into the frontend server through a dedicated Kubernetes Secret. Never supply it as a build argument or browser setting. Confirm pod rollout and key availability without printing the value. Groq has its own key for the seven-mode Chat tutor, generated quizzes, speech transcription, analysis, planning and handwriting feedback. Handwriting OCR, Vapi and planner email have separate credentials. Tutor, quiz and image generation limits are per worker, so set an account budget for shared deployments.
5. Use a test account to complete a first lesson, return after sign-in, edit goals, save a group, submit and retry a quiz, switch accounts and review the result. Check account recovery, checkout and cancellation using development billing. Verify microphone access, Japanese voice, handwriting recognition, chat streaming, generated images, mail delivery to a test sink and the consent flow before enabling paid traffic. Check real phones and large review queues. Run a staging smoke test through the actual ingress and monitor logs for rejected plans and unexpected redirects.

## Deliberate behavior changes

- Practice previews under `/learn` work without an account. Their local completion markers guide the next activity without awarding graded progress.
- The dashboard uses completed sessions and playable review items. The calendar, streak, daily review count and Mochi use the learner’s saved time zone, with UTC as the fallback. Both correct and incorrect answers in completed spaced review sessions count toward the daily target. Ordinary practice, session starts and submission retries add no extra reviews. Sessions that predate stable quiz question IDs can require a fresh start. Historical grades remain intact.
- Marking a grammar pattern learned is idempotent and links to the Learned filter. It awards no quiz credit. Spaced grammar quizzes use their own question IDs.
- The translation preference hides optional English glosses while keeping required questions and choices readable. Preferred language informs Mochi when the question does not suggest a language. It does not translate the entire app.
- The generated quiz bookmark starts at the learner’s saved level and shows an in-session score. The graded grammar practice route saves progress. The generated quiz uses the same Groq integration as the other AI tools. The unmounted vocabulary importer was removed. The retired Neo4j, game, kanji compounds and compound-validation API stubs now return 404 instead of a hardcoded 503.
- Handwriting feedback now rejects a missing word or sentence with HTTP 400, before calling OCR. Startup returns an error on an occupied API port and leaves the original process running.
- Groq’s [model retirement notice](https://console.groq.com/docs/deprecations) informed the default GPT-OSS model choices. The quiz uses [structured output](https://console.groq.com/docs/structured-outputs) and rejects malformed or ambiguous question sets. The illustration endpoint uses [OpenAI GPT Image 2.6 Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare). No model quality or credit usage measurements were made against live providers.
- The deployment workflow, production sign-in, OAuth, MFA and billing, other live provider output, production data migration, email delivery and physical devices have not been verified in this local run. The separate Jellyfin integration remains outside the website release.
