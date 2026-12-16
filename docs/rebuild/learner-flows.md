# Learner flows and route decisions

Source review of `origin/main` at `6f0b5f4`. The [Next app](../../lang-portal/frontend/app) has 29 page files and 18 API handlers. The decisions and tests below are proposals. No live account, billing, or provider actions were performed.

**Design around one completed session.** Let a visitor try a short, local example, pick a level or accept the default, and see what needs a plan before creating an account. Preserve the chosen activity through Clerk and checkout. After a saved session, show missed items and the next useful action. For a returning learner, prioritize due reviews, then the last activity and the full catalog. An example should never write progress.

## Fix these before measuring engagement

1. **Review can serve the wrong material.** The vocabulary review page sets `useSRS`, but [word session creation](../../lang-portal/frontend/components/study/words-flashcard.tsx#L324) selects only `unit` or `jlpt`. [Grammar review](../../lang-portal/frontend/app/srs-review/grammar/page.tsx) writes a persistent flag without restoring it. Make review a route-specific input before any auto-start. In [Go](../../lang-portal/internal/handlers/flashcard/flashcard_generation.go#L245), filter due items by type before limiting them so a long kanji queue cannot hide due words.
2. **The score can look saved after a failed request.** Words, kanji, grammar and reading calculate results locally, then clear the saving indicator even on failure. Their next-session prefetch calls a mutating start endpoint and caches by configuration. [Go creates a session at start](../../lang-portal/internal/handlers/flashcard/flashcard_handlers.go#L59), and [the dashboard counts all starts as completions](../../lang-portal/internal/handlers/dashboard/dashboard_handlers.go#L111). Start only on learner intent. Confirm one submission per learner and session, reconcile scores, refresh dependent queries, and expose retry.
3. **The timer invents an answer.** All four [study controllers](../../lang-portal/frontend/components/study) select a random wrong choice at expiry and advance after 1.5 seconds. Record a distinct timeout with backend support. Keep feedback readable until the learner advances or an explicit auto-advance preference applies.
4. **The learner loses their destination.** [Middleware](../../lang-portal/frontend/middleware.ts) sends protected deep links to bare sign-in. Sign-in forces Study, registration forces Pricing, and the [tour](../../lang-portal/frontend/components/common/tour-guide.tsx) depends on selectors and stored flags across pages. Carry a validated local return path through all three steps. Make guidance skippable and available again from the activity.
5. **Progress can be misleading.** [Empty activity feeds](../../lang-portal/frontend/components/dashboard/activity-feed.tsx) show fictional sessions and achievements. “Daily Progress” uses lifetime vocabulary coverage. Separate new, loading, unavailable and saved states. Show a daily metric only when the numerator, target and learner timezone agree.

## Page decisions

Today guests can reach the homepage, authentication, pricing, terms, privacy and Study. Dashboard, groups, the review hub and courses require sign-in. The library and most practice routes also use a client [subscription gate](../../lang-portal/frontend/components/subscription/subscription-gate.tsx). Companion calls check trial status and usage separately.

Keep retains a task and URL. Rethink changes the flow. Merge preserves incoming links while sharing an implementation. Remove retires a redundant path after checking traffic and replacements.

| Current page | Decision and reason | Acceptance check |
| --- | --- | --- |
| `/` | Rethink. Replace the empty preview with a Japanese example. The [navbar](../../lang-portal/frontend/components/layout/navbar.tsx#L34) hides account actions on phones. | On a phone, try an answer, see the reading and meaning, then reach sign-in, plans or Study. |
| `/sign-in/[[...sign-in]]` | Rethink. The password form treats every incomplete Clerk state as a failure. | Email, Google and GitHub complete or explain recovery. Resume the requested lesson after any required challenge. |
| `/sign-up/[[...sign-up]]` | Rethink. Preserve email-code verification and OAuth while explaining access early. | Wrong or expired codes can be retried. A verified account reaches its intended next step once. |
| `/sso-callback` | Keep Clerk’s callback and CAPTCHA mount. Align redirects with email authentication. | Test new, returning and canceled OAuth flows without redirect loops. |
| `/pricing` | Keep Clerk Billing. Reconcile the free-tier metadata, hard-coded gate copy and actual trial/plan eligibility. | Guest, free, eligible trial, Basic, Pro and expired states agree with checkout. Canceling checkout keeps the original destination. |
| `/terms`, `/privacy` | Keep as separate public documents. | Both open signed out from pricing and footer, with readable mobile headings and distinct canonicals. |
| `/business-info` | Rethink access. The public layout recognizes it, middleware currently blocks guests. | Public business disclosures are reachable from pricing without sign-in. |
| `/dashboard` | Rethink as the returning learner’s starting point. “View All Activity” currently opens Study. | A new account has no invented history. A saved result updates totals, dates and activity. History opens actual history. |
| `/study` | Rethink the public catalog. Ten equal choices obscure what to do first. Keep custom ordering. | Guests see access requirements. Members start or review. Keyboard, touch and drag reach every activity without losing order. |
| `/vocabulary` | Keep words, kanji, audio, search, filters and group assignment together. | Opening `?group=ID`, paging, clearing filters, then returning preserves the intended results without duplicates. |
| `/groups` | Merge into vocabulary management while retaining direct entry and current account access. | Create, rename, favorite, add and remove owned items. A failed update leaves membership accurate. |
| `/grammar` | Keep the JLPT and learned-status browser. | Search by structure or form, filter levels and return from detail at the same position. |
| `/grammar/[id]` | Keep examples, readings and “learned” action. | Invalid IDs give a recoverable missing state. Marking learned updates list and detail once. |
| `/settings/[[...rest]]` | Rethink. Unsubscribed accounts currently redirect to Pricing. Separate account access from premium study controls. | A signed-in free learner can sign out and manage their profile. JLPT level, timezone, daily target and study preferences survive reload. |
| `/study/words` | Keep configurable word practice with course, unit, part of speech, display fields and audio. | “All units” stays selected. A hidden field never discloses the requested answer. |
| `/study/kanji` | Keep character, meaning, on/kun readings, group filtering and audio. | Verify each prompt direction and an empty group. No blank answer choices. |
| `/study/grammar` | Keep JLPT question types and end-of-session explanations. | Passage order, selected answer and explanation match the original question after shuffling. |
| `/study/reading` | Keep passage practice. Long text and choices need room on mobile. | Scroll through a long passage, answer, and read feedback before advancing. |
| `/study/word-builder` | Keep the timed kanji game, hints and refresh. | Drag and tap both form words. Refresh preserves the valid session ID. Expiry and manual finish submit only once. |
| `/study/courses` | Merge into word practice. The separate runner stops on the final card without submitting. | Preserve course and unit selection, apply the same entitlement check and save a complete session. |
| `/study/flashcards` | Merge the extra chooser into Study. | An old bookmark offers words and kanji directly. |
| `/study/flashcards/words`, `/study/flashcards/kanji` | Merge into `/study/words` and `/study/kanji`. Both pairs already share controllers. | Each alias resolves once to the matching activity without duplicating a session. |
| `/srs-review` | Rethink as a due queue. The dashboard counts all due types while this page offers only vocabulary and grammar. | Every counted item has a reachable review path. Distinguish zero due, filtered out and unavailable. |
| `/srs-review/vocabulary` | Keep a direct review entry into word practice. | Assert `content_source=srs` and only this learner’s due words even with a saved course. |
| `/srs-review/grammar` | Keep a direct review entry into grammar practice. | First request has `use_srs=true`. Leaving restores the previous regular practice settings. |
| `/study/[type]/[id]` | Rethink the [dispatcher](../../lang-portal/frontend/app/study/[type]/[id]/page.tsx). Client-generated IDs do not promise resumability. | Supported activities below each render a working exit. Unknown types return a helpful 404 instead of an empty session. |
| `/study/companion-study/[id]` | Keep the dedicated live call flow with Vapi, usage checks and reconnection. | Permission denied, limit reached, disconnect and hangup release the mic. One call produces at most one saved transcript and returns to Study. |

### Dynamic activity branches

| Type | Decision and reason | Acceptance check |
| --- | --- | --- |
| `chat` | Keep the streaming tutor. Explain prompt selection. | A canceled stream is recoverable. Completing and navigating away save one transcript. |
| `drawing` | Keep handwriting, stroke guides and OCR feedback. | Word, sentence and kanji prompts survive slow feedback. Clear and retry work by touch. |
| `speech` | Rethink as spoken description practice. Separate speech feedback from the optional image. | Microphone denial is actionable. Either provider can fail independently without losing the transcript. |
| `agent` | Rethink “Learning Resources” as a study plan sent by email. | Show the destination before sending. Report delivery only when `email_sent` is true. |
| `words`, `kanji`, `flashcards` | Merge redundant runners after preserving group, unit, review and display settings. | Legacy links land on the right practice mode. Never imply an ignored ID restored prior answers. |
| `quiz` | Remove the unlisted legacy generator after confirming usage and parity. Its service rewrite is development-only. | Migrate active links to grammar practice or retain a supported equivalent until parity is proven. |

## API decisions

The [client](../../lang-portal/frontend/services/api.ts) mixes Next aliases and Go paths. [Production ingress](../../k8s/service.yaml#L441) sends `/api/langportal` directly to Go and routes agent and writing calls through Next. Test deployed routing against [development rewrites](../../lang-portal/frontend/next.config.mjs#L13) for quiz generation, agent, vocabulary import and writing. Preserve Clerk bearer verification and [numeric user mapping](../../lang-portal/internal/server/auth_middleware.go). Enforce ownership and plan checks at the service boundary. Return API errors as structured responses, never sign-in HTML.

| Current Next handler | Decision and dependency | Acceptance check |
| --- | --- | --- |
| `/api/langportal/[...path]` | Keep Go’s [route contracts](../../lang-portal/internal/server/routes.go). Support GET, POST, PUT, PATCH and DELETE where defined. | Compare auth, query, payload, error and response shape for dashboard, users, words, kanji, groups, grammar, reading, builder, chat and subscription usage. |
| `/api/users/me` | Merge this GET alias with `/api/langportal/users/me`. | A first login maps one Clerk subject to one profile and its settings. |
| `/api/flashcards/courses`, `/api/flashcards/courses/[courseId]/units` | Merge GET aliases with matching Go routes. | Changing course clears stale units. Empty courses have a clear fallback. |
| `/api/flashcards/start`, `/api/flashcards/submit` | Merge POST aliases only after parity with Go. | Preserve filters, shuffled answers, thresholds, score, unit completion and one review update per answer. |
| `/api/flashcards/history` | Merge with paginated Go history. | Preserve `page` and `pageSize` across empty, first and last pages. |
| `/api/agent/[...path]` | Keep the authenticated Python plan proxy. | Preserve goal and delivery status through `POST /api/agent/plan/generate`. |
| `/api/writing/[...path]` | Keep Python prompt and OCR routes. | GET a prompt and POST the matching drawing. Surface validation failures without clearing the canvas. |
| `/api/chat` | Keep POST streaming and optional recent-grammar context. | Test streaming, abort and missing context. History still saves through Go. |
| `/api/transcribe` | Rethink multipart POST. The [server action](../../lang-portal/frontend/app/actions/transcribe.ts) makes an internal fetch with no explicit Clerk credential. | Verify identity through the entire hop, Japanese transcription, unsupported format and oversized audio. |
| `/api/analyze-speech`, `/api/generate-image` | Keep independent POST results. Remove raw transcript and prompt logging. | Check entitlement before provider calls and retain partial successes. |
| `/api/speech-study/save`, `/api/companion-study/save` | Merge POST aliases with their respective Go save routes. | Retries preserve the same session ID and never double-count call usage. |
| `/api/subscription/verify` | Remove after confirming consumers. The GET handler reads metadata and leaves billing verification unfinished. | A single entitlement decision covers checkout, renewal, trial, cancellation and expiry. |
| `/api/subscription/cancel` | Rethink the POST. The account UI picks the first item and the handler accepts a supplied item ID. | Verify account ownership, intended plan and effective end date in billing test mode before confirming success. |
| `/api/health` | Rethink the probe. It reports static migration flags, while middleware and tests name `/health`, a Go route with no Next page. | Check the intended service’s actual HTTP status and JSON, including degraded dependencies. |

## Release checks

- **Identity and payment.** Run the same deep link with signed-out, new, active and expired accounts. Wait for Clerk readiness, preserve nonce and CAPTCHA behavior, reject external return destinations, and switch users in the same browser. Query data, cached tokens, session IDs and study preferences must stay scoped to the learner.
- **Session integrity.** Use a fixed set with one correct answer, one mistake and one timeout. Double-tap, open settings mid-question, exercise both [restart choices](../../lang-portal/frontend/hooks/use-study-session-restart-guard.ts), interrupt a save and retry. Verify exactly one completed record, matching score and due dates after reload. A fresh repeat gets a different session ID.
- **Navigation and accessibility.** Extend [existing tests](../../lang-portal/frontend/tests/auth.spec.ts) beyond URL and viewport checks. At 320px, desktop and 200% zoom, complete a session with visible keyboard focus, touch-sized answers, non-color feedback and reachable exits. Verify real empty, denied, offline, retry and missing-page states.
- **Discovery.** [Root metadata](../../lang-portal/frontend/app/layout.tsx) defaults to canonical `/` and indexing. Unify the [homepage structured data](../../lang-portal/frontend/app/page.tsx#L68) fallback host (`sorami.app`) with the layout and sitemap (`sorami.aljufairi.org`). Give public pages distinct canonical URLs, titles and social images. Keep account, authentication and session pages out of search. Consolidate [generated robots](../../lang-portal/frontend/app/robots.ts) and [static robots](../../lang-portal/frontend/public/robots.txt). Crawl the [sitemap](../../lang-portal/frontend/app/sitemap.ts) signed out and assert only canonical public 200s. Retain `/home` and trailing-slash redirects. Confirm which marketing links exist before keeping unused middleware exceptions or development rewrites.
