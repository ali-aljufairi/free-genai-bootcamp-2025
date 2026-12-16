# TanStack ecosystem vs Next.js for Sorami

Independent review of the whole ecosystem, run on 12 December 2026 against `origin/main` at `6f0b5f4`. It extends [assessment.md](./assessment.md), which compared Next.js, TanStack Router and TanStack Start as frameworks. This document asks a broader question. Across **all** listed TanStack libraries, and TanStack AI in particular, does the ecosystem change that comparison? Product facts come from official TanStack, Next.js, AI SDK and Clerk pages read the same day ([Sources](#sources)). The repository was only read: no code, Git history, deployments or accounts were touched, and no paid APIs were called.

## Verdict

**Stay on Next.js and adopt TanStack libraries in it piecemeal, where they fix a real Sorami problem. Choose TanStack Start only if the redesign really is a greenfield client and the limited proof below passes.**

The ecosystem evidence leaves the framework question where assessment.md put it. Almost everything valuable in the ecosystem works inside Next.js:

- **TanStack AI** documents Next.js route handlers in its own quick start.
- **Query** is already used.
- **Form, Table, Virtual, Pacer, Hotkeys, Store and DB** are client libraries.

Start’s main benefit for Sorami is the way Router links validated URL state to loaders and the Query cache. It also offers its own server functions and server rendering. The migration would need to preserve Clerk, content security headers and the deployment. The [Start hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) describes Vite with Nitro as well as Rsbuild with a Node host such as srvx or Express. Test TanStack AI independently of that choice.

What would flip this verdict is listed under [What would change the verdict](#what-would-change-the-verdict).

## How the tools fit one study session

Assume a learner starts an N5 lesson, asks the tutor about a missed word and saves the correction. Both framework candidates should pass the same test.

1. Open a link to a particular deck, level and mode. [Next.js typedRoutes](https://nextjs.org/docs/app/api-reference/config/next-config-js/typedRoutes) checks link destinations. Validate the query string separately. [TanStack Router](https://tanstack.com/router/latest/docs/framework/react/guide/search-params) puts runtime search validation and inferred types on the route.
2. Fetch the due words with Query. Submit a grade once, retry after a simulated lost response and confirm the next due date changes exactly once. Go checks ownership and commits the grade. Query refreshes the dashboard and review count.
3. Open the tutor with the missed word. Aim for one typed response containing the reading, a short explanation and an example sentence. Try chat and transcription with TanStack AI in both frameworks. Compare the same contract with an upgraded AI SDK, including unsupported model behavior, cancellation, latency and error handling.
4. Let the learner confirm a proposed flashcard before Go saves it. Refresh the deck and counters and verify a second account cannot access the result. Keep any billing decisions and model limits on the server.
5. Reopen the lesson after sign-in and check the same deck and mode. Record which approach required less custom code for route validation, auth, error recovery and deployment.

## Why assessment.md needed this addendum

The earlier review evaluated Start and Router and touched on Query. This review asks how much additional value Sorami gains from combining them with AI, DB, Form and the other libraries. Many have standalone React adapters. The main integrations specific to Start are route loading, server rendering and server functions.

## Ecosystem inventory

This covers the 20 entries on [tanstack.com/libraries](https://tanstack.com/libraries), which calls itself "the full set of public TanStack libraries", plus the tools listed beside them. Status labels are the site's own. Where a cell says "not stated", the site gives no label or framework list.

| Library | Status (site label) | Sorami need it maps to | Works in Next.js? | Needs Start/Router? | Value now |
| --- | --- | --- | --- | --- | --- |
| [Start](https://tanstack.com/start/latest) | Stable ([overview](https://tanstack.com/start/latest/docs/framework/react/overview); [1.0 stable post](https://tanstack.com/blog), 13 Oct 2026; RSC experimental) | Replaces Next as the server and SSR layer: 18 route handlers, middleware, metadata | n/a (it is the alternative) | Is the framework | Only with a greenfield client (see verdict) |
| [Router](https://tanstack.com/router/latest) | No label | Typed search params for vocabulary filters, study config, return path through sign-in ([learner-flows.md](./learner-flows.md) item 4) | No (replaces the App Router) | Is the router | Medium, but needs a framework move |
| [Query](https://tanstack.com/query/latest) | No label | Already in use: [ClientLayout.tsx:17](../../lang-portal/frontend/app/ClientLayout.tsx#L17), 16 files use `useQuery`/`useMutation` | Yes (already) | No | **High:** retire the parallel [lib/cache.ts](../../lang-portal/frontend/lib/cache.ts) and make mutations honest about failure |
| [DB](https://tanstack.com/db/latest) | **1.0 RC** (RC1 announced 29 Oct 2026; [releases](https://github.com/TanStack/db/releases) still "Pre-release" on 10 Dec) | Client-side live queries over vocabulary and progress, offline outbox ([offline transactions](https://tanstack.com/db/latest/docs/guides/offline-transactions)) | Plain React `DbProvider` in the overview; Next.js not mentioned on pages read | SSR integration is described as Start-specific | Low now; revisit after 1.0 and after Go submission is idempotent |
| [AI](https://tanstack.com/ai/latest) | "fresh"; [1.0 post](https://tanstack.com/blog) 23 Oct 2026; `@tanstack/ai` 1.8.0 ([releases](https://github.com/TanStack/ai/releases)) | Tutor chat, transcription, speech feedback, images, possibly the planner stream | **Yes**, per its [quick start](https://tanstack.com/ai/latest/docs/getting-started/quick-start) (`app/api/chat/route.ts`) | No | Medium: see [deep dive](#tanstack-ai-deep-dive) |
| [Form](https://tanstack.com/form/latest) | v1 | Sign-in/up custom flows, settings, word import (currently `react-hook-form` + zod) | Yes (React adapter) | No | Low: `react-hook-form` works; swap only if a form is being rewritten anyway |
| [Table](https://tanstack.com/table/latest) | v9, "fresh" | Vocabulary browser, history lists (3 table files today) | Yes (headless) | No | Low–medium for vocabulary browsing |
| [Virtual](https://tanstack.com/virtual/latest) | No label | Long vocabulary or kanji lists; nothing is virtualized today | Yes | No | Low–medium; add if a list measures slow |
| [Pacer](https://tanstack.com/pacer/latest) | **beta**; "mostly a client-side library today" ([overview](https://tanstack.com/pacer/latest/docs/overview)) | Debouncing search inputs. It **cannot** be the server-side rate limit that the provider routes lack | Yes | No | Low |
| [Hotkeys](https://tanstack.com/hotkeys/latest) | beta | Keyboard flashcard grading on desktop | Yes | No | Low, nice to have |
| [Store](https://tanstack.com/store/latest) | alpha | Would overlap the 10 persisted Zustand stores in [stores/](../../lang-portal/frontend/stores) | Yes | No | None: Zustand works, so don't churn |
| [Devtools](https://tanstack.com/devtools/latest) | alpha | One panel for Query, Router and AI in development | Yes | No | Low (development only) |
| [Charts](https://tanstack.com/charts/latest) | No label (1.0 post 5 Oct 2026) | Dashboard charts (Recharts today) | Presumably (React); not verified | No | None now |
| [Markdown](https://tanstack.com/markdown/latest) | No label | Rendering streamed tutor replies ("docs and AI streams"); `react-markdown` today | Not verified | No | Low; check during the AI proof |
| [Highlight](https://tanstack.com/highlight/latest) | No label | No code to highlight | — | — | None |
| [Redact](https://tanstack.com/redact/latest) | No label (announced 26 Oct 2026) | "Alternative runtime for React": no Sorami need | — | — | None, too new |
| [Intent](https://tanstack.com/intent/latest), [Oracles](https://tanstack.com/oracles/latest), [Config](https://tanstack.com/config/latest), [CLI](https://tanstack.com/cli/latest) | alpha / alpha / none / alpha | Package publishing, agent skills, scaffolding, behavior-preservation tooling | n/a | No | None for the product. Oracles (announced 3 Dec 2026) is too new to rely on |
| Tools: TanChat, Application Starter (Alpha), Builder, Stats | — | Scaffolding a Start app for the proof | n/a | — | Proof convenience only |

**Substitutions that hold either way:** Zustand stays, `react-hook-form` stays until a form is rewritten, Recharts stays, and Sentry stays (`@sentry/nextjs` or `@sentry/tanstackstart-react`). Only Query and possibly AI are worth adopting now. Both work in Next.js.

## Three stacks compared on equal terms

Each column assumes the framework-independent Phase 0 fixes from [assessment.md](./assessment.md#phase-0-baseline-and-hardening-needed-by-every-option) and the Go blockers from [services.md](./services.md#release-blockers-for-the-study-loop) are done. **None of the three stacks fixes those for you.**

| Criterion | 1. Next.js as is (plus upgrades) | 2. Next.js + selected TanStack | 3. Start + integrated TanStack |
| --- | --- | --- | --- |
| Framework work | Rename `middleware.ts` to `proxy.ts`, pin Next 16.x ([16.5](https://nextjs.org/blog/next-16-5) is current), Clerk Core 3 | Same | New app: Vite, Router, Start, Nitro or `srvx` |
| AI layer | AI SDK 5 → current (v7 docs are live at [ai-sdk.dev](https://ai-sdk.dev/docs/ai-sdk-core/transcription)) | AI SDK upgrade **or** TanStack AI in route handlers | TanStack AI in server routes |
| Typed routes and search params | Link checking via `typedRoutes`, separate query validation | Same | Router combines typed links and search validation |
| Data layer | Query + ad hoc cache | Query only; retire `lib/cache.ts` | Query (+ Router loaders); DB later |
| Strict nonce CSP with Clerk | Built in | Built in | **Hand-built** (Clerk's TanStack middleware has no CSP option, per assessment.md) |
| Marketing SEO | As today | As today | SSR or prerender via `head()` |
| Deployment on k3s/Watt | Unchanged | Unchanged | Verify the Vite/Nitro or Rsbuild/Node output |
| Regression surface | Lowest | Low (per library, reversible) | Highest (every page and edge at once) |
| Days after Phase 0 (assessment.md estimates) | 3.5–10 | 3.5–10 + 2–5 for the AI trial | 18–33, overlapping the redesign if it rewrites pages |
| What you get for it | Stability | Most of the ecosystem value | Typed URLs, Vite, server functions, one vendor's conventions |

Column 2 captures the main AI and client data benefits. Column 3 adds an integrated route model with validated search parameters, loaders and Start server functions.

## TanStack AI deep dive

### What Sorami's AI actually is today

| Feature | Code | Provider / library | Shape |
| --- | --- | --- | --- |
| Tutor chat | [app/api/chat/route.ts](../../lang-portal/frontend/app/api/chat/route.ts), [ai/providers.ts](../../lang-portal/frontend/ai/providers.ts), client [chat-study.tsx](../../lang-portal/frontend/components/study/chat-study.tsx) | AI SDK 5 (`streamText`, `toUIMessageStreamResponse`, `useChat` + `DefaultChatTransport`), `@ai-sdk/groq` | Streaming, system prompt selected by the client, reasoning extraction for DeepSeek R1. **No tools, no structured output.** Saved to Go `/chat/sessions` |
| Speech transcription | [app/api/transcribe/route.ts](../../lang-portal/frontend/app/api/transcribe/route.ts) | Raw `fetch` to Groq `whisper-large-v3` | Multipart; in-route `auth()`; 25 MB limit |
| Speech analysis | [app/api/analyze-speech/route.ts](../../lang-portal/frontend/app/api/analyze-speech/route.ts) | AI SDK `generateText`, Groq Llama 3.3 | Free text. No auth in the route; logs transcript and prompt ([line 11](../../lang-portal/frontend/app/api/analyze-speech/route.ts#L11), [line 14](../../lang-portal/frontend/app/api/analyze-speech/route.ts#L14)) |
| Image from text | [app/api/generate-image/route.ts](../../lang-portal/frontend/app/api/generate-image/route.ts) | `@google/genai`, `gemini-3-pro-image-preview` | Returns a base64 data URL; no auth in the route |
| Voice companion | [use-companion-call-session.ts](../../lang-portal/frontend/components/study/companion-study/use-companion-call-session.ts) | Vapi web SDK (client), usage in Go ([00027](../../lang-portal/internal/database/migrations/00027_companion_study_usage.sql)) | Realtime voice outside any JS server |
| Learning plans | [agent/graph.py](../../agent/graph.py), [agent/api.py](../../agent/api.py) | Python LangGraph, `langchain-groq`, Tavily | Node-keyed stream (services.md found it drops the plan) |
| Handwriting | [writing-practice/core.py](../../writing-practice/core.py) | Google Cloud Vision OCR + Groq SDK | Python, image preprocessing and candidate ranking |

There is no OpenAI usage in the repository. [media.md](./media.md) only proposes OpenAI transcription for the Jellyfin service. `groq-sdk` sits in `package.json` but nothing in the frontend imports it.

### Provider support in TanStack AI, checked against Sorami's needs

| Sorami need | TanStack AI | Evidence |
| --- | --- | --- |
| Groq chat with streaming | Yes: `@tanstack/ai-groq`, `groqText`; tools and structured output (JSON-object fallback on models without strict schema); `reasoning` → `reasoning_effort` | [Groq adapter](https://tanstack.com/ai/latest/docs/adapters/groq) |
| Groq Whisper transcription | Yes: `groqTranscription` (`whisper-large-v3`, `-turbo`) | Same page |
| Groq TTS | Yes: `groqSpeech` (Orpheus; English and Saudi Arabic voices listed, **no Japanese voice listed**) | Same page |
| Sorami's current Groq model IDs (`llama-3.3-70b-versatile`, `deepseek-r1-distill-llama-70b`, `qwen-qwq-32b`, …) | **Not in the adapter's model table**, which lists gpt-oss, Qwen 3.8 and prompt-guard. Whether arbitrary IDs type-check or are accepted was not verified. Separately, check that Groq still serves these IDs, whatever the library | Same page; [ai/providers.ts](../../lang-portal/frontend/ai/providers.ts) |
| Gemini image generation | Yes: `geminiImage`, listing `gemini-3-pro-image` and others. Sorami calls `gemini-3-pro-image-preview`; the mapping is unverified | [Gemini adapter](https://tanstack.com/ai/latest/docs/adapters/gemini) |
| Gemini transcription | Not found on the adapter page | Same page |
| OpenAI (future media service) | Yes: `openaiText`, `openaiTranscription`, `openaiSpeech`, `openaiRealtime`, `openaiImage`, plus OpenAI-compatible base URLs | [OpenAI adapter](https://tanstack.com/ai/latest/docs/adapters/openai), [OpenAI-compatible](https://tanstack.com/ai/latest/docs/adapters/openai-compatible) |
| Realtime voice (a possible Vapi replacement) | OpenAI, Gemini, Grok, ElevenLabs. **Not Groq** | [Comparison page](https://tanstack.com/ai/latest/docs/comparison/vercel-ai-sdk) |
| OCR for handwriting | No OCR primitive. Only vision-capable chat models (e.g. Gemini image input) | [Gemini adapter](https://tanstack.com/ai/latest/docs/adapters/gemini) |
| Python LangGraph planner | TanStack AI is TypeScript only. Its client can talk to **any AG-UI server** ("single-turn user messages work … multi-turn history with tool results works"). LangGraph gets an AG-UI endpoint from the separate `ag-ui-langgraph` PyPI package (0.0.x, not TanStack) | [AG-UI compliance](https://tanstack.com/ai/latest/docs/migration/ag-ui-compliance), [ag-ui-langgraph](https://pypi.org/project/ag-ui-langgraph/) |

### What gets easier with TanStack AI

1. **One provider layer for three routes.** Chat (`groqText`), transcription (`groqTranscription`) and images (`geminiImage`) would share one adapter model, middleware chain and telemetry. Today Sorami uses three styles: AI SDK, raw `fetch` and `@google/genai`.
2. **Telemetry and usage.** `otelMiddleware` emits GenAI semantic-convention spans and token metrics for chat **and** media calls, with `captureContent` off by default. `onUsage` middleware is the natural hook for writing per-learner usage to Go ([OTel](https://tanstack.com/ai/latest/docs/advanced/otel), [middleware](https://tanstack.com/ai/latest/docs/advanced/middleware)). The AI SDK has `experimental_telemetry` too, which Sorami already enables, so this improves on today rather than adding something new.
3. **Content guard and abort.** `contentGuardMiddleware` redacts or blocks streamed text, `abortController` stops the run, and the run stops when the client disconnects.
4. **Tools with approval, if the tutor ever gets tools.** Isomorphic `toolDefinition` with `.server()`/`.client()`, `needsApproval`, typed context, and `maxIterations` ([tool approval](https://tanstack.com/ai/latest/docs/interrupts/tool-approval)). Examples: "look up this word in my deck", "add to review". Sorami has **no tools today**, so this is future value.
5. **Structured speech feedback.** `outputSchema` with zod could replace the free-text Japanese/English analysis with typed corrections the UI can render and Go can store.
6. **A planner stream that one client can render.** If the Python service emitted AG-UI events, the planner and the tutor could share one client protocol. That would also replace the node-keyed stream services.md found broken. This is a Python-side change that only *enables* reuse. It depends on a 0.0.x third-party package.

### What stays custom with either SDK

- **Authentication and entitlement.** Call Clerk `auth()` in every route, check the plan and quota against Go's subscription service, and return 401/403 JSON. TanStack AI only validates the AG-UI body shape (`chatParamsFromRequest`).
- **Rate limiting and spend caps.** TanStack AI has none ("not found"), and Pacer is client-side. Put them in Go or a small shared store.
- **Business-input allowlists.** Today the client sends `selectedModel` and `selectedPrompt` ([route.ts:86–89](../../lang-portal/frontend/app/api/chat/route.ts#L86)) and the server trusts them. An unknown prompt yields `undefined` and no system prompt, and an unknown model throws. TanStack AI's docs say to allowlist `forwardedProps`, but the allowlisting is still Sorami's code.
- **Grammar context.** Fetching recent grammar from Go stays custom, and it returns nothing until the `/grammar/recent` route-order bug is fixed.
- **Chat persistence.** Go `/chat/sessions` is the record. `@tanstack/ai-persistence` would be a second store unless you write an adapter onto Go, so don't adopt it.
- **Vapi companion, Python OCR and the LangGraph planner** do not move into TanStack AI.
- **Per-call cost in currency for chat.** TanStack AI documents token usage and media cost tracking. A chat cost in currency was not found. Price × tokens stays Sorami code.
- **Sentry.** No Sentry integration is documented. Exporting OTel to Sentry, or capturing errors in `onError`, has to be wired by hand.

### Cost and risk of switching the tutor

- **Migration is mechanical but touches the wire protocol.** The server switches from `streamText` to `chat()` and from the UI Message Stream to AG-UI SSE. The client switches from `@ai-sdk/react` to `@tanstack/ai-react` `useChat({ connection: fetchServerSentEvents(...), threadId })`. `@tanstack/ai-vercel-compat` bridges the two in either direction while you port. It drops system messages and token usage in some directions, and the comparison page contradicts the bridge pages on whether the protocol is supported ([compat guide](https://tanstack.com/ai/latest/docs/migration/ai-sdk-compatibility)).
- **Staying on the AI SDK isn't free either.** Sorami is on `ai` 5, and v7 docs are live. Either path is an AI upgrade, so judge TanStack AI against "upgrade the AI SDK", not against "do nothing".
- **Churn.** TanStack AI reached 1.0 on 23 Oct 2026. Its 1.0 upgrade changed the stream terminator, renamed fields and required lock-step versions ("a 1.0 client needs a 1.0 server"). Its Groq model table already differs from the intro text. Pin exact versions.
- **The token bill is unchanged.** Spend depends on model choice, prompt size (the Grammar-Explainer prompt is long) and per-learner limits, not on the SDK.

**Conclusion for AI:** TanStack AI fits Sorami's Groq + Gemini mix well, with first-party Groq transcription and TTS adapters, and it runs in Next.js. It is a reasonable replacement for the AI SDK upgrade Sorami needs anyway. It does not make auth, quotas, persistence, OCR, Vapi or the Python planner easier, and it gives no reason to change frameworks.

## Cross-cutting concerns

| Concern | Effect of the TanStack ecosystem |
| --- | --- |
| **Clerk** | Next keeps `clerkMiddleware` with strict CSP. Start uses `@clerk/tanstack-react-start` and a hand-built CSP. TanStack AI routes need `auth()` either way. Go and Python bearer verification is unchanged. |
| **Caching** | Query is the right client cache in every option. Remove `lib/cache.ts` and the five-minute global `staleTime` on learner progress. Mark authenticated SSR `private, no-store` if you move to Start. |
| **Offline spaced repetition correctness** | No service worker or IndexedDB exists today. Session state lives in persisted Zustand, and scheduling runs in Postgres (`update_srs_progress`). DB offline transactions and Query paused mutations both send retries. Both are **only correct if Go submission is idempotent and atomic** ([services.md blocker 3](./services.md#release-blockers-for-the-study-loop)). DB sends an `idempotencyKey`, but the server must honor it, and DB documents no conflict resolution beyond rollback. Build offline review only after the Go fixes, and keep scheduling server-side. |
| **JLPT content and levels** | Lives in Postgres and Go (`grammar_store.go` level-slicing bug). No library affects it. |
| **SEO** | Equivalent for `/`, `/pricing`, `/terms`, `/privacy` in Next and Start. Router alone stays weakest. |
| **Observability** | Sentry exists for both frameworks. TanStack AI's OTel middleware is a real improvement for provider-call telemetry in either framework. Point it at whatever OTel collector exists, or at none, and keep `captureContent` off. |
| **Homelab (k3s, Watt, single node)** | Next retains the existing deployment. For Start, test the selected Node build on the actual host. Check Watt compatibility and capacity for a parallel deployment. |

## Few users, willingness to rebuild, greenfield vs migration

A small audience may make a staged rollout easier to coordinate. Protect each learner’s saved data through either transition. The amount of UI that will survive the redesign drives migration effort.

- **Migration (redesign changes look and flow, not most components):** stay on Next. Upgrade AI on a separate branch, try TanStack AI there, retire `lib/cache.ts`. That is the cheapest route to the ecosystem's value.
- **New frontend.** If most screens are being replaced, some porting work overlaps the redesign. Test Start on one working flow against the same Go API. Keep Next if the trial fails.

Whichever is chosen, AGENTS.md should say which stack new code targets, so agents stop mixing patterns.

## What would change the verdict

Toward **Start**:
- the redesign confirmed as a rewrite of most pages
- Clerk shipping CSP support for TanStack Start, or the proof producing a strict nonce CSP with Clerk and Turnstile in under a day
- Nitro v3 stable, or `srvx` proven on k3s
- typed URL state (filters, review mode, return paths) becoming central to the redesign

Toward **plain Next + AI SDK**:
- TanStack AI's Groq adapter rejecting the models Sorami needs
- AG-UI SSE breaking through Cloudflare or the ingress
- another breaking TanStack AI release before the trial ends

Toward **DB**:
- a final DB 1.0, plus idempotent Go submissions, plus a product decision that offline review matters

## Limited proof (4–5 days, staging only)

Run it after Phase 0, on a branch. Nothing in production changes.

**Part A: TanStack AI inside the current Next app (2 days).**
1. Port `/api/chat` to `chat()` + `groqText` + `toServerSentEventsResponse`, and `chat-study.tsx` to `@tanstack/ai-react`. Keep the Go `/chat/sessions` save.
2. Port `/api/transcribe` to `groqTranscription`, with Japanese, `whisper-large-v3`.
3. Add in-route `auth()`, the model and prompt allowlists, a per-user request cap in Go, `otelMiddleware` with `captureContent: false`, and `onUsage` logging token counts.
4. Optional: `geminiImage` with the model Sorami uses today.

**Part B: Start slice (2–3 days), only if the redesign is a greenfield client.** This is assessment.md's [testable experiment](./assessment.md#testable-experiment), with Part A's chat route reused verbatim as a Start server route. That reuse is the test of the "AI is framework-neutral" claim.

**Pass criteria:**
- Streaming Japanese replies render with reasoning for at least one reasoning model, and stop cleanly on abort and on client disconnect.
- A signed-out POST returns 401 JSON, and an unknown model or prompt returns 400.
- Transcription quality on 5 recorded Japanese clips matches the current route (same text, or differences explained).
- Streams survive Cloudflare and the k3s ingress without buffering (time to first token within 20% of today).
- OTel spans show model, duration and token usage, with no message content.
- With Part B: the identical route file works in Next and in Start.

**Kill criteria:**
- The adapter can't use a Groq model Sorami needs without casts or patches.
- The SSE stream is buffered by the ingress and can't be fixed in configuration.
- The bridge or the port loses message parts the UI needs.
- Any item is blocked for more than a day.

On a kill: upgrade the AI SDK instead. Assessment.md's kill rules govern Part B.

## Realistic risks

| Risk | Likelihood / impact | Mitigation |
| --- | --- | --- |
| TanStack AI API churn after a recent 1.0 | Medium / Medium | Pin exact versions, keep the AI code behind one module, keep the compat bridge as a fallback |
| Groq model IDs retired or unlisted | Medium / Medium (applies to any SDK) | Verify against Groq before porting; keep one server-side model allowlist |
| Provider routes left open during a port | Medium / High | In-route auth is part of the proof; add a contract test |
| AG-UI SSE buffering through Cloudflare or nginx ingress | Low–Medium / Medium | Measure in the proof; set `X-Accel-Buffering: no` / ingress buffering off |
| Relying on 0.0.x `ag-ui-langgraph` for the planner | Medium / Low (planner is optional) | Fix the planner's final-state read first; consider AG-UI later |
| DB adopted before Go is idempotent, causing double-counted reviews | High if done early / High | Defer DB; Go blocker 3 first |
| Start CSP and Nitro risks (from assessment.md) | Medium / High | Part B criteria |

## Sources

TanStack (read 12 Dec 2026):
- [Libraries index](https://tanstack.com/libraries), [blog index](https://tanstack.com/blog) (Start 1.0 stable 13 Oct; AI 1.0 23 Oct; Redact 26 Oct; DB 1.0 RC1 29 Oct; Oracles 3 Dec 2026)
- AI: [overview](https://tanstack.com/ai/latest/docs), [quick start](https://tanstack.com/ai/latest/docs/getting-started/quick-start), [server-only quick start](https://tanstack.com/ai/latest/docs/getting-started/quick-start-server), [Groq](https://tanstack.com/ai/latest/docs/adapters/groq), [Gemini](https://tanstack.com/ai/latest/docs/adapters/gemini), [OpenAI](https://tanstack.com/ai/latest/docs/adapters/openai), [OpenAI-compatible](https://tanstack.com/ai/latest/docs/adapters/openai-compatible), [middleware](https://tanstack.com/ai/latest/docs/advanced/middleware), [OTel](https://tanstack.com/ai/latest/docs/advanced/otel), [tool approval](https://tanstack.com/ai/latest/docs/interrupts/tool-approval), [persistence](https://tanstack.com/ai/latest/docs/persistence/overview), [AG-UI compliance](https://tanstack.com/ai/latest/docs/migration/ag-ui-compliance), [v1 upgrade](https://tanstack.com/ai/latest/docs/migration/v1), [AI SDK migration](https://tanstack.com/ai/latest/docs/migration/migration-from-vercel-ai), [AI SDK compatibility](https://tanstack.com/ai/latest/docs/migration/ai-sdk-compatibility), [comparison with the AI SDK](https://tanstack.com/ai/latest/docs/comparison/vercel-ai-sdk) (vendor-authored), [GitHub](https://github.com/TanStack/ai) and [releases](https://github.com/TanStack/ai/releases)
- DB: [overview](https://tanstack.com/db/latest/docs/overview), [offline transactions](https://tanstack.com/db/latest/docs/guides/offline-transactions), [releases](https://github.com/TanStack/db/releases)
- Query: [persistQueryClient](https://tanstack.com/query/latest/docs/framework/react/plugins/persistQueryClient), [mutations (offline)](https://tanstack.com/query/latest/docs/framework/react/guides/mutations)
- [Start overview](https://tanstack.com/start/latest/docs/framework/react/overview), [Pacer overview](https://tanstack.com/pacer/latest/docs/overview), [Table](https://tanstack.com/table/latest), [Form](https://tanstack.com/form/latest/docs/overview)

Others:
- Next.js: [16.5 release](https://nextjs.org/blog/next-16-5), [blog](https://nextjs.org/blog)
- AI SDK: [transcription (current docs)](https://ai-sdk.dev/docs/ai-sdk-core/transcription), [Groq provider](https://ai-sdk.dev/providers/ai-sdk-providers/groq.md)
- AG-UI for LangGraph: [`ag-ui-langgraph` on PyPI](https://pypi.org/project/ag-ui-langgraph/) (third party, 0.0.x)
- Clerk, Nitro, Sentry and Start migration sources: see [assessment.md § Sources](./assessment.md#sources)

Not verified: whether TanStack's Groq adapter accepts model IDs outside its table, whether Groq still serves Sorami's configured models, Next.js support for DB's SSR, behavior of Watt with Start output, and Sentry ingestion of TanStack AI OTel spans. The proof covers the first two and the last.
