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

## Ask Mochi and navigation

On desktop the Mochi mark sits at the top of the sidebar. Hover or move keyboard focus into the narrow rail to reveal labels without moving the lesson. Select the button beside Sorami to keep the panel open. Each section starts closed and opens in place. On phones the sidebar gives way to the bottom dock.

Signed-in learners can open Mochi from the floating cat in the lower-right corner or press Command or Control + Shift + M. The panel retains an unsent draft when closed or when navigation collapses. New chat clears it. On mobile, the cat sits at the right edge of the dock. Learners can pin three activities. The next three distinct activities they opened appear under Recent. Pins, visits, sidebar state and sound settings are scoped to the current account in this browser. A shortcut to a session-based activity creates a fresh session ID. Opening an activity has no effect on its score.

Open the Mochi store at `/store` from Today, the desktop sidebar, the command palette or the shirt button in Mochi’s window. Both free and paid learners can shop. Saved vocabulary, kanji, grammar and reading sets award one point per correct answer. Free vocabulary courses count too. A saved Word Builder game awards one point per accepted word. Misses, previews, incomplete sessions and repeated submissions earn no extra points.

The six original milestone items use lifetime earnings. A separate balance subtracts purchases at the price paid. The 26 shop items cost 12–320 study points. The store displays each Japanese name and plays a matching MP3. If the recording cannot play, the speaker switches to the device’s Japanese voice. Previewing and changing an outfit are free. Check that all six scenes work with a friend, a hat and neckwear. After equipping one, reload the dashboard and confirm the saved scene. Remove it and verify the other choices stay in place. The learner must confirm before points are spent, then equip a purchase separately.

For the store check, use a new free learner. Open **Earn points → N5 · Sorami Starter**. The full seed gives four units of ten words each, covering weather and nature, school, meals and town. Complete the first two units. Twenty correct answers should earn 20 points. Cancel the Sprout purchase, confirm the balance is unchanged, buy it for 12 points and equip it. Refresh and verify 8 points remain. Confirm the balance, owned state and equipped items on Today and in the floating assistant. Check a second account and verify the first learner’s items and balance stay private. Verify that spending down to zero leaves unlocked milestones usable. The offline browser suite simulates Clerk, speech synthesis and the API. The PostgreSQL server tests check ownership, concurrent purchases, duplicate retries, all 20 prices and preservation of pre-upgrade earnings.

The six starter lessons and the store use [56 prerecorded Japanese clips](../../lang-portal/frontend/public/lessons) generated with the Marin voice. Playback makes no speech API calls. Check the pronunciation labels on the level picker, lesson and store. Switch words during playback and verify that the first speaker stops. The public Chromium suite decodes the recordings and checks their levels and distinct waveforms. The signed-in suite plays おにぎり to completion, exercises the device fallback with a damaged 芽 recording, and checks that pronunciation suppresses simultaneous purchase sounds.

Twelve locally synthesized cues cover practice starts, correct answers, missed answers, retries, completion, saves, failures, notifications, Mochi replies, purchases, equipping and unlocks. The melodies draw on koto, bamboo percussion and wind bells. The [audio tests](../../lang-portal/frontend/tests/study-sounds.mjs) compare each cue against the approved 48 kHz, 16-bit PCM fingerprint. Japanese pronunciation takes priority. Check a recorded word first, then a word without a recording using a Japanese device voice. When the device has no voice list, the player still requests ja-JP. A missed answer descends in pitch. A failed request sounds two drum taps. Verify mute across navigation, including the wardrobe and notifications, and check that playing Japanese audio still works while effects are muted.

Find a page works locally for signed-in learners. It offers shortcuts and searches the same approved destinations as the assistant. For example, searching for “daily” opens Learning preferences. The server and client both restrict destination links, and the learner chooses whether to follow them.

Sending a message to Ask Mochi requires the same paid study access as the Chat tutor. It streams from the [OpenAI Responses API](https://developers.openai.com/api/docs/guides/streaming-responses) using server-selected GPT-4.1 mini with storage disabled. Each turn can use at most three sequential [tool calls](https://developers.openai.com/api/docs/guides/function-calling). The server validates arguments and constructs the destination links. Sharing the current exercise is opt-in for each question. Keep names, account identifiers, email, audio and answer keys out of automatic page context.

Each new question includes the current page or Settings section, navigation layout and up to three pinned and three recent activity types, plus the authenticated learner’s JLPT level, daily review target, translation preference and preferred language when available. On request, Mochi can check reviews due, reviews completed today, the streak, study days, recent completed activities, saved scores, dictionary and grammar entries, and matching personal saved words. The saved-word query checks every personal group and omits group names, IDs and other learners’ records. The server returns an explicit exact-match flag. Missing progress remains unknown. The latest context, destinations and new tools were verified with simulated model replies and isolated data.

An earlier local check used a disposable Clerk development account with Pro metadata. Real OpenAI requests asked about progress and looked up 空 from a shared N5 exercise. A repeat check confirmed an English explanation and links to the first hiragana lesson, personal progress and dictionary results. These checks can use API credit and are excluded from the offline suites. They do not establish teaching quality across a course.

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

For upgrades from schema 40, 41, 42 or 43 to 44, follow the [guarded rollout checklist](../../scripts/sorami-release.md). The release job checks the existing image digests, verifies the backup, applies the schema and checks both services before importing invitation hashes. Keep the invitation CSV outside the repository.

1. Back up the learner database and rehearse on a staging copy. Apply Goose [00037](../../lang-portal/internal/database/migrations/00037_quiz_question_progress.sql), [00038](../../lang-portal/internal/database/migrations/00038_study_session_group.sql), [00039](../../lang-portal/internal/database/migrations/00039_refresh_word_builder.sql), [00040](../../lang-portal/internal/database/migrations/00040_mochi_rewards.sql), [00041](../../lang-portal/internal/database/migrations/00041_trial_codes.sql), [00042](../../lang-portal/internal/database/migrations/00042_mochi_shop.sql), [00043](../../lang-portal/internal/database/migrations/00043_n5_starter.sql) and [00044](../../lang-portal/internal/database/migrations/00044_mochi_scenes.sql) before updating the API. Version 44 adds the scene selection. Existing outfits start with no scene, and a client that omits the field leaves the saved selection alone. Version 43 adds a free beginner course to the existing vocabulary catalog. Version 42 adds purchases and friends, and changes the award calculation for future saves. It preserves prior credits and outfits. Version 41 adds the trial table used by every subscription check. Verify the API role can read and update the table before shifting traffic. Version 40 records earned points and outfits. Version 39 refreshes derived Word Builder data on existing installations. Preserve the new enum values and nullable column if rolling back the services. After a manual import with explicit group IDs, check the group sequence against the highest ID. An administrator can use the existing `fix_groups_sequence()` function while writes are paused if it is behind.
2. Verify Clerk issuer, JWKS, secret, user mapping and plan slugs with a free and a paid account. Configure the Python services with an HTTPS `CLERK_ISSUER` or canonical `CLERK_JWKS_URL`. Provide the issuer with a custom JWKS URL. Match any `CLERK_AUDIENCE` and `CLERK_AUTHORIZED_PARTIES` restrictions to the development or production instance. Review legacy subscription metadata before relying on it.
3. Deploy the updated Go API and Python services first. Confirm the authenticated `/api/langportal/subscription/plan` decision. Set NEXT_PUBLIC_APP_URL to the exact public origin and build the frontend with the Clerk publishable key. Set VAPI_PUBLIC_KEY on the Next server or supply NEXT_PUBLIC_VAPI_PUBLIC_KEY at build time. Configure `GO_BACKEND_URL`, `AGENT_SERVICE_URL`, `WRITING_SERVICE_URL` and private credentials at runtime. Route agent, writing and generated quizzes through Next for the server-side plan check. The [manifest example](../../k8s/example.yaml) is a reference. Compare it to the private ingress before rolling out.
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

### Conversation verification

Start Conversation from a paid test account on the configured site origin. Verify one POST to `/api/companion-study/call` per intentional start. Refusing microphone access must create no call. The server checks the origin and the Go allowance before requesting the selected scenario from Vapi. A declined start must leave the learner on the setup screen with a useful error. Do not record room links, tokens, transcripts or microphone audio in troubleshooting logs.

With an authorized live test, confirm Japanese audio in both directions, interrupt the network briefly and check that the original room resumes with no second creation request. End the call and check the saved session and allowance once. The local browser suite uses the installed SDK with simulated transport. It cannot verify live account configuration, audio or billing. Start throttling runs per Next worker and monthly usage counts saved sessions.
