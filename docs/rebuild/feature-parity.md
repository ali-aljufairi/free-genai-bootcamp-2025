# Sorami feature parity

See [verification and release notes](verification.md) for the rebuilt implementation, checks performed and remaining live checks. This document describes the historical baseline.

This inventory follows the original Next app at `origin/main` commit `6f0b5f4af0915975723780d40979740a5ede3db2`. It covers direct URLs as well as visible navigation. The [learner flows](./learner-flows.md) describe proposed changes. This checklist keeps the original behaviors visible even when several pages now share a runner.

## What the local test proves

From the repository root, with the frontend dependencies installed, run

```sh
cd lang-portal/frontend
node tests/parity-baseline.mjs
```

The [fixture and checker](../../lang-portal/frontend/tests/parity-baseline.mjs) need no Git checkout history, environment variables, credentials, browser, server or network. They parse the working tree, including untracked source. A failure names the missing contract and sets a nonzero exit status.

| Checked in source | Evidence required |
| --- | --- |
| 29 App Router page patterns | A matching page with a callable default export. Directory groups and renamed parameters are allowed. A single segment cannot replace a catch-all. |
| 18 route handlers, 30 explicit method exports | A callable export for **each** original method at the corresponding path. A stray comment, type declaration or different handler with the same method does not count. Extra routes are allowed. |
| Feature contracts | Ten activity identifiers, eight dispatcher branches, three grammar and six reading question types, seven tutor modes and selected request fields for vocabulary filters, flashcards, settings, tutoring, handwriting, planning, speech, Companion and Word Builder. |

The test follows static and literal dynamic imports for these feature checks. It checks dispatch comparisons in the dynamic page and follows the dedicated Chat route when present. If routing moves to a lookup table or a different framework, adapt the extractor and keep the original URL and value fixtures independent of the implementation. To audit the original inventory, use `git ls-tree -r --name-only 6f0b5f4:lang-portal/frontend` and `git show '6f0b5f4:lang-portal/frontend/app/study/[type]/[id]/page.tsx'` from the repository root.

During baseline review, the checker passed against the pinned tree and the rebuild source. A separate in-memory test of the checker detected 17 deliberate regressions, including a missing page, a non-callable handler, a type-only alias, a commented-out method, dropped activity and quiz variants and missing request fields. These mutations are outside the normal command.

**A passing run is source evidence only.** A redirect, an unreachable option or an error response can still pass. It does not start Next, evaluate middleware, follow redirects, verify links, authenticate, exercise the service behind a proxy, check a payload on the wire or prove a save. Everything below is a browser or integration test case. Record the account state, viewport, URL, observed request and result for each run. Keep credentials, recordings and learner data out of test reports.

## Access and navigation

Use the following access levels for the **original** pages. Check guest, signed-in free, eligible trial, Basic, Pro, expired and unavailable-plan states. A redesign may open previously restricted account or disclosure pages. Verify each change deliberately.

- **Public** works signed out. **Account** requires a Clerk session. Original middleware sent protected deep links to bare `/sign-in`.
- **Plan** also checks Basic or Pro through Clerk's plan claims or the normalized `subscription_plan` public metadata. During loading, wait for Clerk and the user. A guest gets sign-in and a signed-in learner without access gets a pricing path. Settings originally redirected the latter to pricing. **Companion** has the separate usage checks below.
- Check direct requests and navigation independently. A client gate cannot establish server authorization. For API tests use a test Clerk session, forward the bearer token, verify the service maps it to the correct learner, and check missing, expired and wrong-owner requests. Switch between two test learners in one browser. Tokens, profile, saved progress and private drafts must stay with their owner.
- On desktop, exercise the home link, sidebar collapse and expand, active item and collapsed labels. Reach Dashboard, Vocabulary, Study, Grammar, Review, Groups and Settings. On a phone the original bottom bar put Dashboard, Vocabulary, Study and Settings first, with Review, Grammar and Groups under More. Sessions under `/study/` hid that bar. Check that every session has an exit and that returning to Study retains the learner's position.

### Entry, onboarding and billing

| Original URL | Access | Exercise and observe |
| --- | --- | --- |
| `/` | Public | Read the feature overview, start the tour, open pricing, register as a visitor or start Study as a member. Check the logo, dashboard or sign-in and sign-up links, footer support email, terms and privacy. The old preview was decorative. |
| `/sign-in/[[...sign-in]]` | Public | Sign in with email and password, Google or GitHub. Switch to registration, recover from a failed challenge and check session activation. The original successful sign-in went to Study. |
| `/sign-up/[[...sign-up]]` | Public | Register with email and password, receive and enter the email code, try an invalid code, return to edit, or use Google or GitHub. Check CAPTCHA and the link back to sign-in. Registration originally continued to pricing. |
| `/sso-callback` | Public | Complete the Clerk redirect and CAPTCHA for both account states. Test cancellation, the original sign-in versus registration destinations and any validated return path. |
| `/pricing` | Public | Browse Clerk Billing offers, see current paid plan and status, choose or change a plan, cancel checkout and return after success. A new subscription originally continued to Study. Follow legal links. Compare displayed trial, currency and renewal terms with test checkout. |
| `/terms`, `/privacy` | Public | Read both documents and open `/terms#commercial-transactions-act` from billing. Verify the section anchor, support information and return navigation. |
| `/business-info` | Account | Original middleware restricted this marketing page. Verify access from public billing pages, disclosures, payment and cancellation information, contact and website links, terms and privacy. Check the address placeholder before publication. |

**Tour.** The original onboarding was an optional, replayable tour. No separate onboarding page existed. Start from home, navigate forward and back through the introduction, AI tools and benefits, then continue to the Study header and activity walkthrough. The catalog had ten activities. The description map omitted Reading, so only nine had a tour step. Paid accounts finished on Study. Others continued to the pricing overview and plan table. A subscribed visitor continuing directly on pricing saw a shorter overview. Test dismissal on each page, completion, replay, navigation during loading and a stale continuation. The original browser keys were `sorami-tour-continue`, `sorami-tour-progress` and `sorami-tour-completed`. The source shows page continuation and completion, with no guarantee of resuming an arbitrary step.

Treat a free lesson or a new `/onboarding` flow as additional coverage. Test a guest lesson without writing account progress, then a new learner's level and goal through reload, checkout and return to the intended activity. Verify the tour remains discoverable independently.

### Dashboard, library and groups

| Original URL | Access | Exercise and observe |
| --- | --- | --- |
| `/dashboard` | Account | Check display name and fallback, sessions completed, due count, JLPT, studied versus available words, recent activities with relative times, active dates and streak. Test a new account, a returning learner, a failed request and a saved session. Both old action links led to Study. The old daily label used lifetime word coverage and empty feeds could show sample items. Use real account totals and empty states. Adjust today’s count, complete another review, restore the recorded count and check the next local day. Open Notifications with the keyboard to check due reviews, upcoming reviews, goal completion and the empty state. |
| `/dashboard/learning` | Account | From Today, check 30 days of saved activity totals and recent dictionary items with repeated mistakes. Inspect the summary, enable or disable sharing in this browser, then switch learners and confirm separate results and preferences. Chat tutor and Ask Mochi require their existing plan access. |
| `/vocabulary` | Plan | Search, switch Words, Kanji and Both, filter and clear, scroll past page one, verify visible and total counts, then follow `?group=ID` and clear it. Deduplicate by kind and ID. Check mobile and desktop filters, empty results and recovery. |
| `/groups` | Account | Search by name and description, create with name and optional description, see favorite indicator and word and kanji counts, open the filtered vocabulary link, edit name and description, save or cancel. In the editor search members by kanji, kana, romaji or English and remove a word. Check persistence and failure without stale counts. The old editor exposed word removal only. |
| `/grammar` | Plan | Start at the learner's JLPT level and easier levels. Toggle several levels, keep at least one, select all, filter all, learned or unlearned, and search or clear by key, base form or structure. Check match count and overall learned fraction and percentage. Open a detail and go back. |
| `/grammar/[id]` | Plan | Read level, key, base form, structure, meaning, notes, cautions, fun fact, Japanese examples with single and compound ruby readings and English glosses. Use Shadowing to replay an example, hide the sentence and compare it with an optional local recording. Switch sentences and verify the microphone stops and the recording disappears. In Dictation, type before revealing the example and check spelling without changing the graded history. Mark learned once and confirm list progress after reload. Try a missing ID and an unsuccessful save. |

**Vocabulary filters and item actions**

- Combine JLPT N5–N1 or all with one or several groups. For words combine has-kanji, all or multiple parts of speech (noun, verb, adjective, adverb, particle, prefix, suffix, expression) and all, unstudied or studied. Check matches from each selected category. The old search sent only the first part of speech. For kanji check on and kun reading availability. Compare default order with frequency order, originally applied to kanji within each fetched page.
- Compare word spellings, kana, romaji, meanings, part of speech and JLPT with kanji character, on/kun readings, meanings and JLPT. Play and stop audio, test the Japanese speech synthesis fallback, then open the encoded Jisho lookup for both kinds.
- Create a group inline with the button or Enter. Select multiple groups on one item and add it to all. Star a word and a kanji, verifying that the Favorites group is found or created, selected on the profile and populated. Test a duplicate addition and a partial failure. The old star performed an add, with no general unfavorite toggle.

### Settings

`/settings/[[...rest]]` originally required a **Plan**. Its desktop tabs and mobile list with a back action covered the same six areas. Verify that signed-in learners can still manage their account if a paid plan lapses.

| Area | Exercise and observe |
| --- | --- |
| Account and security | Save a display name and verify it on Dashboard. Inspect primary and additional email addresses and verification status. Check connected providers, address and verification, disconnect a test provider and refresh. Follow password recovery, inspect enabled two-factor status, sign out to home and verify cached credentials and private data clear. |
| Billing within Account | Check no-plan, active and past-due views, plan name, start date, next payment amount and date, payment warning and legal link. Change plan or review cancellation, dismiss it, then in a billing sandbox confirm end-of-period cancellation of the correct owned subscription. Refresh status and check remaining access. |
| User preferences | Change `hide_english`, `ui_language` (English or Japanese), `timezone`, `daily_review_target` (1–100) and `current_jlpt_level` (N5–N1). Verify save, failure and reloading the profile. Original choices included UTC, US Eastern, Central, Mountain and Pacific, London, Paris, Tokyo, Shanghai and Sydney. Check that the level seeds practice and grammar. When the [pronunciation pilot](pronunciation.md) is enabled, check the paid learner’s opt-in and fallback to device speech. Saving a language preference alone does not prove full translation. |
| Words, Kanji, Grammar and Word Builder | Exercise each set of controls in the study tables below from settings and from the activity. Change one setting, reload, start practice and check the actual request. Reading originally had in-activity preferences only. Check that a due review or course session leaves ordinary settings intact. |

The old app persisted activity order, restart warning, per-subject practice preferences, builder options, selected Companion assistant and a local copy of JLPT in the browser. The profile, favorite group and five user preferences used service calls. Verify both a fresh browser and one with existing preferences.

## Study and review

| Original URL | Access | Exercise and observe |
| --- | --- | --- |
| `/study` | Public | Open all ten activities. Five go directly to Words, Kanji, Grammar, Reading and Word Builder. Five generate session IDs for Chat, Drawing, Agent, Speech and Companion. Reorder via drag, reload, navigate away and return. Check touch, keyboard and any reset action. Guests can browse the catalog without starting a paid session. |
| `/study/words`, `/study/flashcards/words` | Plan | Practice by level or course and optional unit, including all courses and all units. Change course, clear a stale unit, select several parts of speech and verify the filter in the request. Show or ask for kana, kanji, romaji and English. Test pronunciation on a Japanese prompt. |
| `/study/kanji`, `/study/flashcards/kanji` | Plan | Choose level, all groups or one group. Try an empty group. Show or ask for character, on reading, kun reading and English meaning. Verify audio when supplied and handle missing readings without blank choices. |
| `/study/flashcards` | Plan | The original chooser offered word and kanji routes. Verify both choices remain reachable if this URL redirects. Ensure an alias starts at most one session. |
| `/study/courses` | Account | Select course by name and level, optional unit by path and name, and 5, 10, 15 or 20 cards. Practice Japanese to English with shuffled options. Check final submission and unit progress. The old standalone runner stopped at the last card without submitting. |
| `/study/grammar` | Plan | Run all types and each of `grammar_choice`, `passage_grammar`, `sentence_composition`. Toggle SRS. Verify shared passages and the question number within each passage. Keep highlights across questions without obscuring numbered blanks. Review the prompt, selected answer, correct answer and explanation for every question after completion. |
| `/study/reading` | Plan | Run all types and each of `information_search`, `long_passage`, `medium_passage`, `reading_comprehensive`, `reading_topic`, `short_passage`. Toggle SRS. Highlight text with ruby using a pointer or keyboard, reload, undo and check separation between learners on the same device. Check scrolling, line breaks, question order within a shared passage, wrong-answer explanation and final score on a phone. |
| `/study/clips` | Account | Open Clips from Study. Only selected Jellyfin libraries sync. Verify private transcription, per-server cloud consent and revocation, generated labels and listening without an English track. Keep unchecked automatic transcripts out of questions and answer choices. Play a pending clip to the end, correct its Japanese, clear a mismatched translation and confirm it. Check that a repeat sync preserves the correction and changed source text requires a fresh check. Play through a private HTTPS address, retry after reconnecting, and verify bare or expired file URLs fail. With no clips, see the empty state and the link form. Link a server, copy the token once, remove a server and see its clips go. Save a YouTube moment from a watch, short or youtu.be link, preview it, see a wrong link or a moment over 30 seconds refused, quiz on it in the YouTube player and remove it. Browse YouTube playlists by search or channel, capture the last eight seconds, or choose a line from a local SRT or WebVTT file. Pick a show, mixed practice, listening, fill the gap, line meaning, practiced words, word meaning or word reading. Select 5, 10 or 20 clips and the due-only toggle. Verify autoplay, tap to pause, replay and fullscreen. Check that a reading question hides hints until answered. Save a word question twice and verify a single update to both the word and clip. Follow the Clips queue from Review to `/study/clips?review=due`. Play each clip on a phone and desktop, answer by keyboard, retry a failed save, and replay clips from the results. Another learner never sees these clips. |
| `/study/word-builder` | Plan | Start a timed game, open settings, build valid and invalid words, refresh the pool, reach expiry, inspect results and play again. See the game cases below. |
| `/srs-review` | Account | Read the spaced repetition explanation and navigate to the original vocabulary and grammar queues. Test an empty queue, a failed count and a nonzero queue. Kanji and reading review links are additions to this hub. |
| `/srs-review/vocabulary` | Plan | With a saved course and mixed due items, check the first word request sends `content_source=srs` and returns only due words. The old page toggled a local flag that the word runner ignored. |
| `/srs-review/grammar` | Plan | Check `use_srs=true` on the first request, no unrelated new questions and a useful empty state. Exit and confirm the learner's previous regular settings. The old page persisted the review flag. |
| `/study/[type]/[id]` | Plan | Open each of the eight types below directly, including bookmarks absent from the hub. Use Back to Study and check the completion destination. Unknown types should recover safely. A generated ID alone never established resumability. |
| `/study/chat/[id]` | Plan | The original Chat link now has a dedicated page. Check the full workspace, access prompt, seven tutor modes, local draft recovery, Back to Study and Save and Finish. |
| `/study/companion-study/[id]` | Companion | This more specific route owns voice calls. Test access, scenarios, reconnection, saving and exit separately from text chat and recorded speech. |

### Shared practice checks

In Learning preferences or a clip set, change Furigana among Above my level, All words and Off. The choice follows the signed-in learner across the study pages in that browser. Check grammar examples, vocabulary, reading, conversation examples and clip feedback. Unknown levels can receive hints. Unrecognized text and unavailable lookups keep the original Japanese.

1. **Configuration.** Use N5 through N1, counts 5, 10, 15, 20, 25 and 30, mastery threshold 1–10 correct (default 3), and a per-question timer off or 10, 15, 20 or 30 seconds. Check saved defaults, a non-default profile level and a deliberate subject override. The old flashcards started with valid ask options, grammar after first use, reading and builder after a preference change. If start is now explicit, confirm the saved configuration is ready without re-entry.
2. **Question and answer fields.** Check each direction, multiple choices of fields, bulk select and clear where available, and a missing field. Prevent an empty prompt, an empty answer set or the requested answer appearing on the prompt. The word default was kana to English and kanji was character to English.
3. **Progress.** With a known set, answer correctly, answer incorrectly, double-tap an option, wait out a timer, and check selection lock, progress, score, feedback and advance. Original expiry picked a random wrong option and advanced automatically. Verify the new expiry behavior never attributes an invented choice to the learner. Check the last answer is included once.
4. **Restart.** After one answer open settings. Resume unchanged, edit then keep the current session, edit then start over, dismiss the dialog and repeat with the warning suppressed. Keeping must restore the old choices and progress even after a reload of preferences. Restarting must use the new choices and a new ID. Check mobile exit, desktop back and an empty result set.
5. **Save.** Check `session_id`, ordered `card_id` or `question_id` and the selected answer index against the shuffled options. Confirm score, percentage, saving state, failed-save recovery, repeat with the same settings and a new configuration. Test an interrupted response and retry. Check exactly one completed record, updated dashboard, history and next review dates. Neither opening settings nor prefetching another set should count as a completion.

### All eight dynamic branches

Use `/study/<type>/<id>` for each row. The original dispatcher sent completion callbacks to Dashboard. Drawing and the flashcard runners had their own controls inside the shared Back navigation.

| Type | Reachable workflow and specific cases |
| --- | --- |
| `words`, `kanji` | These used the corresponding regular runner. Verify both aliases and their settings and exit paths. |
| `flashcards` | Legacy combined word and kanji tabs. Check multi-level JLPT, course and optional unit, due items, word part of speech as a **display and answer field**, normal show and ask fields, 5–30 cards in steps of 5 **plus 50**, timer off, 10, 15, 20, 30 **or 60 seconds**, and shuffle on or off. Check score, correct and wrong counts, duration, repeat and new session. The selector also listed word group without wiring a group picker, and kanji unit without its own course picker. Verify usable equivalents when consolidating. A redirect alone does not establish parity. |
| `quiz` | Unlisted generated grammar quiz. Select N5–N1 and **3**, 5, 10, 15 or 20 questions. Generate, answer once, inspect grammar point, correction and explanation, advance manually, complete and see the score. Check failed generation and restart. The old service rewrite was local to development. |
| `chat` | Select model and tutor mode, send by button or Enter, check empty input and a busy stream, read Markdown replies and scroll through the conversation. Test service errors, leave and return, then verify a single saved transcript with roles, message IDs, model and mode. The old component attempted background save on exit. Its Finish view depended on a completion flag that was never set. Verify an explicit finish path if exposed. |
| `drawing` | Switch between kanji, word and sentence prompts. Request another prompt, draw with touch or mouse, undo, erase, resume drawing, clear and submit. Block an empty canvas. Test retry after failure. Check romaji, meaning and focus word for sentences, and character readings, JLPT, stroke count, animated SVG guide, show or hide, play or pause, reset and next stroke for kanji. Check feedback and kanji accuracy and grade. |
| `agent` | Request a general study plan with an empty goal, then enter a specific learning goal and submit with Enter or the button. Check busy, retry, generated plan, recipient and delivery outcome. Simulate both `email_sent` values. The old success toast could claim delivery even when false. Use a test mail sink. |
| `speech` | Allow or deny microphone access, start and stop recording, inspect the level meter and elapsed time, read the Japanese transcription and Markdown analysis, view the generated image and finish. Test failed transcription and failure of either downstream service independently. Retain partial success and verify the save, repeat recording and device cleanup on exit. The old Finish control depended on the image. |

**Tutor variants.** The original model list contained `llama-3.3-70b-versatile` (default), `llama-3.1-8b-instant` and `deepseek-r1-distill-llama-70b`. Test selection, persistence in the transcript and unavailable-model handling. The seven prompt IDs were `Grammar-Explainer` (default), `sentence-construction`, `japanese-only`, `grammar-focus`, `conversation-partner`, `speech-analysis-japanese` and `vocabulary-builder`. For both grammar modes verify recent grammar context and graceful operation without it.

**Word Builder.** Choose JLPT, 3, 5 or 10 minutes, reading and meaning hints, automatic validation and automatic clearing on success. Drag two, three and four kanji into slots, swap and remove them, validate manually, then automatically. Check incorrect input, attempts, formed words and time remaining. Refresh with the session ID and used kanji IDs, check a failed refresh and ensure the same session continues. At expiry verify a single submission of formed words, attempts, elapsed time and refresh count. Check accuracy and the kanji, kana and English results before restarting. The original formed-word removal component was unmounted and the game ended on the timer.

**Companion.** Check Clerk Basic and Pro plus the service fallback for an eligible trial. Verify monthly count, limit, remaining calls, upgrade prompt with one to three left, exhausted Basic and unlimited Pro. Recheck `can_start` before requesting microphone access. Select and remember casual talk, job interview, keigo or angry customer. Start a call, observe speaking state and partial and final transcripts for both speakers, and end it. Simulate denied permission, a transient disconnect, three failed reconnect attempts, navigation away and repeated hangup. Verify device cleanup, one saved call with final transcripts and duration, one usage increment and return to Study.

## HTTP and data contracts

These are the 18 **Next** handler paths. Counts include explicit exports only. A catch-all exporting five methods does not mean its upstream accepts every method on every resource. Verify the query string, body, identity, status, response format and error path at both ends. Exercise test fixtures for paid services, billing and email.

| Methods | Next URL | Integration check |
| --- | --- | --- |
| GET, POST, PUT, PATCH, DELETE | `/api/langportal/[...path]` | Forward the authenticated request to the matching Go path. Compare Next forwarding and direct ingress routing for the same learner. See the data map below. |
| GET, POST, PUT, PATCH, DELETE | `/api/agent/[...path]` | Python planner uses POST `/api/agent/plan/generate` with optional `learning_goal`. Inspect `email_sent` and `email_recipient` in the response. |
| GET, POST, PUT, PATCH, DELETE | `/api/writing/[...path]` | GET `random-sentence` and `kanji/random`. POST a base64 PNG in `image` to `feedback-word` with `target_word`, `feedback-sentence` with `target_sentence`, or `kanji/feedback` with `kanji_id` and `character`. Word prompts come from Go. |
| GET | `/api/users/me` | Check the matching Go profile and settings for the current Clerk subject, including first login. |
| GET | `/api/flashcards/courses`, `/api/flashcards/courses/[courseId]/units` | Check course level and unit ownership, IDs, names, paths and empty results. |
| POST | `/api/flashcards/start`, `/api/flashcards/submit` | Forward to the corresponding Go methods. Compare source, filters, display and answer fields, card IDs, selections and returned counts. |
| GET | `/api/flashcards/history` | Keep `page` and `pageSize` through the proxy. Verify first, last and empty pages. |
| POST | `/api/chat` | Send `messages`, `selectedModel` and `selectedPrompt`. Verify incremental UI message stream, interruption and unavailable context. Go stores the transcript separately. |
| POST | `/api/transcribe` | Send multipart `file`. Check Japanese transcription, unsupported format, empty file and over 25 MiB. The old server action made an internal fetch, so verify identity on each hop. |
| POST | `/api/analyze-speech`, `/api/generate-image` | Send `transcript` for analysis and `text` for an image. Verify analysis and image data independently, including provider errors. |
| POST | `/api/speech-study/save`, `/api/companion-study/save` | Confirm the matching Go records. Speech carries session ID, transcript, analysis, image, duration and model. Companion carries session and assistant IDs, both final transcripts, start and end times and duration. Verify field naming across each hop. |
| GET | `/api/subscription/verify` | Compare the returned plan and active status with Clerk Billing. Original verification read metadata and left Stripe verification incomplete. |
| POST | `/api/subscription/cancel` | Test item ownership, effective date, denial and refreshed status. The original account screen picked the first item and sent `endNow=false`. Verify the intended plan in the replacement flow. |
| GET | `/api/health` | Check JSON and deployed probe access. Original migration flags were static. Go's `/health` is a separate endpoint. |

### Behind the Go proxy

Paths below are relative to `/api/langportal`. The [client service](../../lang-portal/frontend/services/api.ts) and [Go registrations](../../lang-portal/internal/server/routes.go) have different scopes. Entries here cover the original registrations including support endpoints without a dedicated screen. The local fixture checks the Next boundary only.

| Area | Original resources and checks |
| --- | --- |
| Dashboard | GET `/dashboard/learning`, `/dashboard/quick-stats`, `/dashboard/study_progress`, `/dashboard/recent_activities?limit=10`, `/dashboard/activity_dates` and `/dashboard/last_study_session`. Compare dates, streaks, completed sessions and due totals with saved records. PUT `/dashboard/daily-progress` changes only the signed-in learner’s goal progress. Verify stale days and outdated recorded counts return 409. |
| Identity | GET `/users/me`, PUT `/users/me/favorite_group` with `group_id`, GET and PUT `/users/:id/settings`. The old display-name action attempted PUT `/users/:id` without a registered handler. Confirm an owner-scoped replacement actually persists `display_name`. |
| Vocabulary | GET `/words`, `/words/search`, `/words/random`, `/kanji`, `/kanji/random` and `/vocabulary/search`. Compare page and pageSize with word search limit and offset. Verify `q`, `jlpt`, comma-separated `group_id`, `part_of_speech`, `has_kanji`, `correct_count`, `onyomi` and `kunyomi` on applicable requests. |
| Groups | GET and POST `/groups`, PUT `/groups/:id`, POST `/groups/:id/words` or `/groups/:id/kanji`, DELETE `/groups/:id/words/:wordId` or `/groups/:id/kanji/:kanjiId`. Check names, descriptions, membership and per-kind counts. |
| Practice | For each of `/flashcards`, `/grammar` and `/reading` use POST `/start` and `/submit`, GET `/history`. Also GET `/flashcards/courses`, `/flashcards/courses/:courseId/units` and `/flashcards/parts-of-speech`. Test saved answer order, mastery and review scheduling. |
| Grammar reference | GET `/grammar`, `/grammar/:id` and `/grammar/recent?limit=10`, POST `/grammar/:id/learned`. Check recent context resolves independently of numeric detail IDs. |
| Word Builder | POST `/word-builder/start`, `/word-builder/refresh` and `/word-builder/submit`. Check the level, time, pool, valid words and used IDs remain tied to the same session. |
| Tutor and voice | GET and POST `/chat/sessions`, POST `/chat/sessions/:id/assessment`, `/speech-study/save` and `/companion-study/save`. GET `/subscription/usage` and `/subscription/check-limit` when configured. Verify limits before calls and after saves. |
| Legacy resources | GET and POST `/study_activities` and `/study_sessions`. GET `/study_activities/:id`, `/study_activities/:id/sessions`, `/study_sessions/:id` and `/study_sessions/:id/words`. POST `/study_sessions/:id/words/:word_id/review`. The hub had disabled legacy creation. Verify any remaining consumers separately. |

### Additional routing and gaps

- Check `/home` to `/`, trailing-slash normalization with query strings, missing pages, global retry and return home. Verify `/robots.txt` and `/sitemap.xml`, including the original public entries for home, pricing, Study, terms and privacy. The old tree had static and generated robots definitions. Middleware exceptions such as `/help` were not pages. Check Clerk CAPTCHA and the optional analytics proxy under the deployed content security policy.
- Original local rewrites included `/api/quiz-gen/:path*`, `/api/vocab-importer/:path*`, agent and writing. The generated quiz used POST `/api/quiz-gen/quiz/generate` with `level` and `num_questions`. A GET-by-ID hook existed without a mounted lookup. Verify deployment routing separately. Python also exposed direct search and random word-sentence helpers without corresponding portal actions.
- **Imports.** The original `useWordImport` hook attempted single or sequential POSTs to `/api/langportal/words`. No page mounted it and Go exposed only GET at that path. Do not count the unused hook or development rewrite as a working importer. If the rebuild exposes import, test valid, duplicate and malformed entries, a partial failure, per-account ownership and refreshed search and group counts.
- **Final browser pass.** Exercise a narrow phone and desktop, touch, keyboard focus, Japanese input composition, zoom, slow and offline states, direct reloads and browser Back. Check missing media, a denied permission, stale session, an empty collection, a failed save and a second account. Capture real browser and integration evidence separately from the source check.
