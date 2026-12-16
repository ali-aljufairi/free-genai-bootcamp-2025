# Frontend framework assessment: keep Next.js, TanStack Router, or TanStack Start

Source review of `origin/main` at `6f0b5f4` (12 December 2026). Documentation and package versions were checked the same day; see [Sources](#sources). This document compares options and lists the decisions Ali needs to make. It does not choose a design. No app code, Git history, deployments or accounts were changed.

Companion reviews: [history.md](./history.md) (what the commit history says), [learner-flows.md](./learner-flows.md) (page and API decisions), and [services.md](./services.md) (Go and Python services).

## Summary for discussion

1. **Sorami uses very little of what makes Next.js distinctive.** 169 frontend files are `"use client"`. Only six page or layout files are server components, and they only export metadata or wrap client components. There are no server-component data reads, no `generateStaticParams`, no ISR or cache tags, and images are `unoptimized`. One server action exists. Next.js mainly does four jobs here: Clerk middleware with a strict per-request CSP nonce, a set of `/api/*` route handlers that hold provider keys, SSR for the marketing pages, and metadata, sitemap and robots.
2. **That makes moving cheap at the page level and expensive at the edges.** Porting 29 pages, which use `next/navigation`, `next/link` and similar imports in 59 files, is mostly mechanical. The risk sits in Clerk, the CSP nonce, the PostHog proxy, Sentry, the Docker/Watt/k3s deployment and the LLM route handlers. A framework change does not reduce that work, and it is where most past fixes landed (see history.md).
3. **TanStack Router on its own is the weakest fit.** It removes the server, so ten or more server responsibilities need a new home: Groq chat streaming, transcription, Gemini images, speech analysis, Clerk Billing cancel and verify, the agent and writing proxies, CSP nonces, auth redirects and marketing SSR. It is only attractive if Ali decides that SEO doesn't matter **and** that the provider calls should move into Go or Python anyway.
4. **The real choice is between refactoring Next.js in place and moving to TanStack Start.** Start is now stable (`@tanstack/react-start` 1.169 was the first stable release; 1.170.1 is current). It has a dedicated Next.js migration guide and an official Clerk SDK. Two of its dependencies are less mature: Node hosting goes through `nitro/vite`, and Nitro v3 is still a release candidate (`3.0.261211-rc`). Clerk's TanStack middleware also has no counterpart to the `contentSecurityPolicy: { strict: true }` helper Sorami relies on in Next.js.
5. **Several defects must be fixed whatever is chosen.** Fixing them first also gives the migration a baseline: any user can read or overwrite another user's settings, a route-order bug silently empties the chat tutor's grammar context, Docker builds ignore the lockfile and install `next@latest`, TypeScript errors are ignored at build time, and the production Kubernetes manifests are untracked. Details are under [Framework-independent findings](#framework-independent-findings).
6. **Run an experiment before deciding.** A three-to-five-day spike that ports a representative slice to Start and deploys it beside the current app on k3s would answer the open questions with evidence. If it fails a kill criterion, refactoring Next.js in place is the lower-risk path. The criteria are under [Testable experiment](#testable-experiment).

## Decisions Ali needs to make

| # | Decision | Why it matters | What depends on it |
| --- | --- | --- | --- |
| 1 | **Which pages must rank in search or unfurl on social media?** Today: `/`, `/pricing`, `/terms`, `/privacy`, and possibly `/business-info` and `/study`. | Determines whether server rendering is needed at all. If none must rank, Router alone becomes viable. | SSR vs SPA, prerendering, hosting shape |
| 2 | **Where should LLM and provider calls live?** Options: a JS server (Next or Start), Go, or the Python services. | Five handlers hold the Groq, Gemini and Clerk secret keys today. Router alone forces a move; Start keeps them in place. | Option B cost, backend boundary |
| 3 | **Keep a strict per-request nonce CSP, or accept a hash- or allowlist-based policy?** | Next.js plus Clerk supplies the nonce today ([middleware.ts:179](../../lang-portal/frontend/middleware.ts#L179)). In Start it must be built by hand; a static SPA cannot issue nonces at all. Sign-up already broke once over CSP (`d5c9554`). | Option B and C risk, Clerk Turnstile |
| 4 | **Sequence or combine the framework change and the learner redesign?** The `codex/sorami-redesign` branch and an untracked `design/` folder suggest a redesign is underway. | Doing both at once removes the ability to compare behavior before and after. | Rollback, test baseline |
| 5 | **Accept a release-candidate dependency (Nitro v3) and Vite 8 in production?** | It is the documented Node path for Start with Vite. The Rsbuild plus `srvx` path avoids Nitro but is less trodden. | Option C hosting |
| 6 | **Upgrade Clerk to Core 3 now?** Sorami pins `@clerk/nextjs` 6.36.4 (Core 2); 7.15.0 is current, and Clerk's documentation defaults to Core 3. | Any option includes this upgrade. Bundling it with a framework change doubles the variables in authentication. | All options |
| 7 | **Bring the production Kubernetes manifests into the repository** (redacted, secrets elsewhere)? | `k8s/service.yaml` and the other real manifests are ignored by `k8s/.gitignore` (`*.yaml`). A rollback cannot be reviewed or reproduced from Git. | Rollback, staging |
| 8 | **Retire the legacy paths?** The quiz generator, the vocabulary-importer rewrites and ingress, `/api/subscription/verify`, and the agent's ShopGenie README. | Each one carried forward is another route to port and test. | Scope of every option |

## What the frontend actually depends on

Counts come from `lang-portal/frontend` at `6f0b5f4`, excluding `components/ui` and `public`. The frontend has about 33k lines of TS and TSX: 5.2k in `app/` and 28.3k in `components/`, `hooks/`, `stores/`, `lib/` and `services/`.

| Next.js feature used | Evidence | Start equivalent | Router-only equivalent |
| --- | --- | --- | --- |
| App Router pages (29) and layouts | [app/](../../lang-portal/frontend/app). 163 of 169 client files hold the UI; the root [layout.tsx](../../lang-portal/frontend/app/layout.tsx) is the only server file with logic. | File routes (`__root.tsx`, `posts.$slug.tsx`). The migration guide has a mapping table. | Same file routes, client-only |
| `next/navigation` (30 files), `next/link` (14), `next/image` (3), `next/script`, `next/font/google`, `next/headers` | `grep "from 'next/"` returns 59 files | `useRouter`/`useNavigate`/`Link` from Router. Replace `next/font` with Fontsource or self-hosted fonts and use `<img>` (images are already `unoptimized: true`). | Same |
| Route handlers (18) | [app/api/](../../lang-portal/frontend/app/api). Five are thin aliases to Go; [langportal/[...path]](../../lang-portal/frontend/app/api/langportal/[...path]/route.ts) is a catch-all proxy that production ingress bypasses. | Server routes (`src/routes/api.*.ts`) with the same `Request`/`Response` model | **Must move**: to Go, Python, a new Node BFF, or the ingress |
| Server-only secrets: `GROQ_API_KEY`, `GEMINI_API_KEY`, `CLERK_SECRET_KEY` | [chat](../../lang-portal/frontend/app/api/chat/route.ts), [transcribe](../../lang-portal/frontend/app/api/transcribe/route.ts), [generate-image](../../lang-portal/frontend/app/api/generate-image/route.ts), [analyze-speech](../../lang-portal/frontend/app/api/analyze-speech/route.ts), [subscription/*](../../lang-portal/frontend/app/api/subscription) | Server functions or server routes. The import-protection guide covers keeping them out of the client bundle. | **Must move** to a server |
| Server action (1) with `revalidatePath` | [actions/transcribe.ts](../../lang-portal/frontend/app/actions/transcribe.ts) makes an internal fetch with no explicit credential (learner-flows.md flags this) | A `createServerFn` POST. `revalidatePath` has nothing to do here, so drop it. | Client calls the server directly |
| `clerkMiddleware`: auth redirect, `/home` and trailing-slash redirects, security headers, **strict nonce CSP** | [middleware.ts](../../lang-portal/frontend/middleware.ts). The matcher includes `/api`, so it is also the only auth on `generate-image` and `analyze-speech`. | Global request middleware in `src/start.ts`: `createCsrfMiddleware` + `clerkMiddleware()` per Clerk's quickstart. **CSP and nonce must be hand-built**; Router has an `ssr.nonce` option. | Redirects in the ingress or nginx. Route guards on the client only (not authorization). No per-request nonce. |
| `metadata` exports, [sitemap.ts](../../lang-portal/frontend/app/sitemap.ts), [robots.ts](../../lang-portal/frontend/app/robots.ts) | Root and `/pricing`, `/terms`, `/privacy` metadata | Route `head()` plus `HeadContent`; sitemap and robots as server routes or build-time prerender (SEO guide) | Prerender plugin or static files; client-side head only |
| SSR of client components (marketing pages) | `/` and `/pricing` are `"use client"` but still server-rendered by Next.js | SSR by default; selective SSR per route | None unless prerendered |
| `rewrites`: PostHog proxy and four local service rewrites | [next.config.mjs:12](../../lang-portal/frontend/next.config.mjs#L12) | Nitro route rules or a server route, or move the proxy to the ingress | Ingress or nginx |
| `@sentry/nextjs` with `withSentryConfig` sourcemap upload | [next.config.mjs](../../lang-portal/frontend/next.config.mjs), `instrumentation*.ts`, `sentry.*.config.ts` | `@sentry/tanstackstart-react` 11.27.0 (verify sourcemap upload in the spike) | `@sentry/react` + Vite plugin |
| `@platformatic/next` / Watt runtime, `output: 'standalone'` | [watt.json](../../lang-portal/frontend/watt.json), [Dockerfile](../../lang-portal/frontend/Dockerfile) | `node .output/server/index.mjs` (Nitro), or keep Watt if it supports the output (unverified) | nginx or any static server |
| `@clerk/nextjs` (≈30 import sites), including `PricingTable`, `useSubscription` (experimental), `AuthenticateWithRedirectCallback`, custom `useSignIn`/`useSignUp` flows | `grep @clerk/nextjs` | `@clerk/tanstack-react-start` re-exports `@clerk/react`, so components and hooks carry over. `auth()` comes from `/server`. | `@clerk/react` 6.22.1 |
| TanStack Query, Zustand persisted stores | [ClientLayout.tsx](../../lang-portal/frontend/app/ClientLayout.tsx), [stores/](../../lang-portal/frontend/stores) | Unchanged; optional Router–Query SSR integration | Unchanged |

**Learner logic is not in the frontend framework.** SRS scheduling lives in Postgres (`update_srs_progress` and related functions in [00008_core_functions.sql](../../lang-portal/internal/database/migrations/00008_core_functions.sql)), called from the Go flashcard, grammar and reading handlers. The client keeps session state in persisted Zustand stores and calls Go through the browser with a Clerk bearer token ([services/api.ts](../../lang-portal/frontend/services/api.ts), [useApiClient.ts](../../lang-portal/frontend/hooks/useApiClient.ts)). In production the ingress routes `/api/langportal` **directly to Go** (see the tracked [k8s/example.yaml](../../k8s/example.yaml) and the untracked live manifest), so no framework sits between the learner and their progress data. The learner-flow defects in learner-flows.md, such as review serving the wrong material, timeouts that invent an answer and saves that appear to succeed after failing, survive every option and need their own fixes.

## Framework-independent findings

These exist on `main` today and are unaffected by the framework choice. Fixing them first creates the baseline any migration is measured against. [services.md](./services.md) independently reports the settings-scoping and route-order issues, along with further Go study-loop blockers (grading against re-queried items, non-atomic submission). Those are also independent of the framework.

| Severity | Finding | Evidence | Note |
| --- | --- | --- | --- |
| **High (security)** | Settings belong to whoever asks. `GET`/`PUT /api/langportal/users/:id/settings` take the numeric user ID from the path and never compare it with the authenticated `user_id`. | [routes.go:117](../../lang-portal/internal/server/routes.go#L117), [user_handlers.go:249](../../lang-portal/internal/handlers/user/user_handlers.go#L249) | Numeric IDs are sequential, so any signed-in user can read or overwrite other users' settings. |
| Medium | `GET /grammar/recent` is shadowed by `GET /grammar/:id`. Fiber matches in registration order, so "recent" reaches the detail handler and fails `ParseInt`. The chat tutor's "recently studied grammar" context is therefore always empty, and nothing reports it. | [routes.go:184](../../lang-portal/internal/server/routes.go#L184), [chat/route.ts](../../lang-portal/frontend/app/api/chat/route.ts) | Confirm with a one-line Go route test. |
| Medium | Paid provider routes (`generate-image`, `analyze-speech`) do no auth, entitlement or rate checking themselves. They rely on the Next.js middleware matcher redirecting signed-out callers to sign-in HTML. `analyze-speech` logs raw transcripts. | [generate-image/route.ts](../../lang-portal/frontend/app/api/generate-image/route.ts), [analyze-speech/route.ts:11](../../lang-portal/frontend/app/api/analyze-speech/route.ts#L11) | **Migration trap:** drop or misconfigure global middleware and these become open endpoints billed to Sorami. |
| Medium | Plan gating for grammar and vocabulary is client-only (`SubscriptionGate`). The Go routes do not check the plan (`c7df148` changed only frontend files). | [subscription-gate.tsx](../../lang-portal/frontend/components/subscription/subscription-gate.tsx), [routes.go](../../lang-portal/internal/server/routes.go) | Whether this matters is a product decision, but it must be explicit before porting the gate. |
| Medium (reproducibility) | Docker builds ignore the lockfile. `COPY package*.json pnpm-workspace.yaml` leaves out `pnpm-lock.yaml`, and `next`, `react`, `react-dom` and `next-themes` are `"latest"`. Production picks up whatever is newest at build time: the lockfile pins Next 16.1.0, npm now serves 16.5.1. Three lockfiles (pnpm, npm, bun) coexist. | [Dockerfile:56](../../lang-portal/frontend/Dockerfile#L56), [package.json](../../lang-portal/frontend/package.json) | A rollback image rebuilt later is not the same image. |
| Medium | `typescript.ignoreBuildErrors: true` | [next.config.mjs:140](../../lang-portal/frontend/next.config.mjs#L140) | The error count is unknown until `tsc --noEmit` runs. It drives the "port pages" estimate in every option. |
| Medium (ops) | Live Kubernetes manifests (`service.yaml`, ingress, CNPG, issuers) are ignored by `k8s/.gitignore` and exist only locally. | `k8s/.gitignore`, [k8s/example.yaml](../../k8s/example.yaml) | Blocks a reviewable staging or rollback plan. |
| Low | `middleware.ts` is deprecated in Next.js 16 and renamed to `proxy.ts`. | [Next.js proxy docs](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) | Mechanical change under Option A. |
| Low | Development rewrites and the example ingress still route `/api/vocab-importer` (removed in `1663a51`) and `/api/quiz-gen` (no service in the repo). | [next.config.mjs:12](../../lang-portal/frontend/next.config.mjs#L12), [useQuiz.ts](../../lang-portal/frontend/hooks/api/useQuiz.ts) | Retire or document before porting. |
| Low | The Go dev fallback is enabled when Clerk init fails unless `APP_ENV=prod` or `ALLOW_DEV_FALLBACK_USER=0`, which makes it default-on outside prod. Inside the middleware it is default-off (`=1`). Production sets `APP_ENV=prod`. | [routes.go:63](../../lang-portal/internal/server/routes.go#L63), [auth_middleware.go:152](../../lang-portal/internal/server/auth_middleware.go#L152) | Make it consistent and fail closed. |

## Obsolete or misleading AGENTS.md instructions

[AGENTS.md](../../AGENTS.md) on `main` steers every coding agent. Several lines no longer match the code:

| Instruction | Reality on `main` | Suggested direction |
| --- | --- | --- |
| "agent: AI shopping/search assistant using LangGraph and Groq LLM" | The service now generates learning plans (`POST /api/agent/plan/generate`, [agent/api.py:112](../../agent/api.py#L112)); the old shopping endpoint is marked deprecated. [agent/README.md](../../agent/README.md) still describes "ShopGenie". | Describe the actual role, or retire it if Ali drops the feature (learner-flows.md: "rethink"). |
| "Python services: Shared `auth.py` pattern" | Two separate, already diverging copies: `agent/auth.py` and `writing-practice/auth.py` differ. | Say "duplicated" or actually share it. |
| "Clerk JWT … never bypass this" | Go has a dev fallback that authenticates as `user_id=1`, and its default differs between two code paths (see above). | State the fallback rule and require fail-closed. |
| "Use single glass-card containers … don't create custom designs without consultation" | A redesign is underway on `codex/sorami-redesign`, and [SORAMI_DESIGN_LANGUAGE.md](../../SORAMI_DESIGN_LANGUAGE.md) exists. These rules will conflict with it. | Point to one design source of truth. |
| "Respect existing architectural decisions" / "the database and code patterns are carefully designed" | The history shows repeated corrective migrations (sequence repairs `00025`, `00031`, `00032`; a no-op `00026_test_migration`). | Keep "never edit a migration" and drop the blanket deference, which discourages agents from flagging defects like the settings IDOR. |
| Core components list | Omits that the Next.js app is also a BFF holding provider keys, and that ingress sends `/api/langportal` straight to Go. The root README still tells developers to run `vocab-importer`. | Add a short boundary map: which process owns which `/api` prefix and which secrets. |
| Typos and structure ("Compre  hensive", a list that starts at "2.") | — | Cosmetic. |

## The three options

### A. Keep Next.js and refactor in place

**What changes:** rename `middleware.ts` to `proxy.ts`. Pin `next`/`react` and copy the lockfile into Docker. Turn TypeScript errors back on. Upgrade Clerk to Core 3. Delete the alias handlers and dead rewrites. Add auth and entitlement checks inside each provider route. Optionally route `/api/agent` and `/api/writing` straight to Python at the ingress, since both already verify bearer tokens.

**Strengths:** no change to the deployment shape (Watt, standalone output, ingress). Keeps Clerk's built-in strict CSP, `next/font`, the metadata API and SSR of marketing pages. Lowest regression surface. The Start team's own comparison says "a different routing model is not, by itself, a reason to rewrite a healthy application."

**Weaknesses:** stays on a framework whose server-component model Sorami doesn't use, with recurring Next-specific upkeep (the middleware→proxy rename, the Turbopack and Sentry plugin workaround in `next.config.mjs`). Typed search params, which would help the vocabulary filters and study configuration, stay manual.

### B. TanStack Router alone (Vite SPA)

**What changes:** a pure client build behind nginx or another static server. `@clerk/react` replaces `@clerk/nextjs`. Every server responsibility in the inventory table moves out: provider calls and Clerk Billing go to Go, Python or a new small Node service; redirects and the PostHog proxy go to the ingress; marketing pages are prerendered or split into a static site.

**Strengths:** simplest runtime, since it is just static files. One backend language if the provider calls go to Go. Fully typed routes and search params.

**Weaknesses:** largest backend scope. Chat streaming with Groq would need rebuilding in Go or a new service. There is no per-request CSP nonce, so the policy must move to hashes or allowlists and Clerk and Turnstile must be re-verified. SEO depends on prerendering, which the Start SPA-mode guide calls "less SEO friendly". Client route guards are not authorization, so every moved handler needs server-side checks. The Start overview recommends Router alone only if you "know with certainty" you won't need SSR, server routes, server functions or middleware, and Sorami uses all four today.

### C. TanStack Start + Router

**What changes:** a parallel `src/` app built with Vite 8 and the Start plugin. Route handlers become server routes with almost the same `Request`/`Response` code. The single server action becomes a `createServerFn`. Metadata becomes `head()`, and sitemap and robots become server routes. `src/start.ts` registers `createCsrfMiddleware` and `clerkMiddleware()`, as in Clerk's quickstart. Auth redirects move into `beforeLoad` with a server function that calls `auth()`. The CSP nonce is generated in middleware and passed to Router's `ssr.nonce`. Sentry moves to `@sentry/tanstackstart-react`, and deployment to Nitro's Node output in the existing Docker/k3s flow.

**Strengths:** keeps SSR, server-held secrets and global middleware, so no backend redesign is needed. Mature typed routing and search-param validation. The official migration guide comes with a runnable before-and-after example and a shared Playwright contract suite, and Clerk has a first-party SDK. Most of the 18 handlers port nearly verbatim.

**Weaknesses and unknowns:**
- The strict CSP must be hand-built. Clerk's TanStack `clerkMiddleware` source has no `contentSecurityPolicy` option, unlike the Next.js one.
- Nitro v3 is a release candidate, and the hosting guide warns that `nitro/vite` "is still under active development".
- The migration guide recommends Node 24+ and pnpm 12. The Dockerfile uses Node 24 and pnpm 10.19.
- Start's server components are experimental. Sorami doesn't need them.
- With `src/start.ts` present, Start drops its default CSRF middleware unless it is added explicitly. Clerk documents this.
- Watt compatibility with Start's output is unverified.

### Side-by-side

| Criterion | A. Keep Next.js | B. Router only | C. Start + Router |
| --- | --- | --- | --- |
| Marketing-page SEO | ✅ as today | ⚠️ prerender or separate site | ✅ SSR or prerender |
| Server-held secrets and streaming chat | ✅ | ❌ must rebuild elsewhere | ✅ server routes |
| Strict per-request CSP with Clerk | ✅ built in | ❌ not possible statically; hash-based instead | ⚠️ hand-built, needs verification |
| Clerk support | ✅ (Core 3 upgrade pending) | ✅ `@clerk/react` | ✅ `@clerk/tanstack-react-start` |
| Typed routes and search params | ⚠️ `typedRoutes` for links only | ✅ | ✅ |
| Deployment change | None | Static and ingress rework, plus a new service if one is added | New Node server build (Nitro RC), same Docker/k3s |
| Backend scope added | None | High | Low |
| Regression surface | Low | High | Medium |
| Reversibility | n/a | Medium (two backends to roll back) | High (parallel app, ingress switch) |

## Work estimate

Units are focused engineer-days for one engineer working with coding agents, at Sorami's current scope. Learner-flow redesign work is **excluded**, and so are the fixes in learner-flows.md. Ranges reflect uncertainty, not padding. The biggest unknowns are the TypeScript error count hidden by `ignoreBuildErrors` and CSP behavior with Clerk and Turnstile.

### Phase 0: baseline and hardening (needed by every option)

| Work | Days | Uncertainty | Why |
| --- | ---: | --- | --- |
| Fix the settings IDOR and the `/grammar/recent` route order, with Go tests | 0.5–1 | Low | Small, local changes |
| In-route auth, entitlement and rate checks on provider routes; stop logging transcripts | 1–2 | Low–Medium | Entitlement source must be decided (Decision 2) |
| Reproducible builds: one lockfile, pinned versions, lockfile copied into Docker | 0.5–1 | Low | |
| `tsc --noEmit` triage, then turn off `ignoreBuildErrors` | 1–5 | **High** | Error count unknown |
| Contract suite: Playwright signed-in study session against seeded Postgres (history.md), plus an HTML and header snapshot of public routes (status, title, canonical, robots, CSP, redirects) per the Start migration guide's inventory step | 2–4 | Medium | CI needs Clerk testing tokens; `@clerk/testing` is already a dev dependency |
| Redacted manifests into Git; documented rollback command | 0.5–1 | Low | Decision 7 |
| **Phase 0 total** | **5.5–14** | | |

### Option A: refactor Next.js

| Work | Days | Uncertainty |
| --- | ---: | --- |
| `proxy.ts` rename, Next pin and upgrade to the current 16.x | 0.5–1 | Low |
| Clerk Core 2 → Core 3 (`@clerk/nextjs` 6 → 7), including custom sign-in, sign-up, SSO callback and Billing components | 2–4 | Medium |
| Remove alias handlers and dead rewrites; route agent and writing via the ingress if desired | 1–2 | Low |
| Typed URL state for vocabulary and study config (optional; `nuqs` or similar) | 0–3 | Low |
| **Total after Phase 0** | **3.5–10** | |

### Option B: Router only

| Work | Days | Uncertainty |
| --- | ---: | --- |
| Vite + Router + `@clerk/react` scaffold, root providers | 1–2 | Low |
| Port 29 pages and 59 `next/*` import sites; route guards | 5–9 | Medium |
| Relocate provider and Billing handlers (chat streaming, transcription, image, speech, subscription), into Go or a new Node service | 4–12 | **High** (Go streaming rebuild vs a thin service) |
| Marketing prerender or static site, head, sitemap, robots | 2–4 | Medium |
| CSP redesign without nonces; re-verify Clerk, Turnstile, Vapi, PostHog | 2–4 | **High** |
| Static hosting, ingress redirects, PostHog proxy, Sentry | 2–3 | Medium |
| Cutover, monitoring, bug tail | 3–5 | Medium |
| **Total after Phase 0** | **19–39** | |

### Option C: Start + Router

| Work | Days | Uncertainty |
| --- | ---: | --- |
| Spike (see below), which doubles as the scaffold | 3–5 | Medium |
| Root document, providers, `src/start.ts` (CSRF + Clerk), hand-built nonce CSP | 2–4 | **High** |
| Port 29 pages and 59 `next/*` import sites, `beforeLoad` guards with server-side `auth()` | 5–9 | Medium |
| Port 18 handlers to server routes and the server action to a server function | 2–4 | Low–Medium |
| `head()` metadata, sitemap, robots, fonts, images, analytics script | 1–2 | Low |
| Sentry, PostHog proxy, Nitro Node output in Docker, k3s rollout (with or without Watt) | 2–4 | **High** (Nitro RC) |
| Clerk Core 3 (comes with the Start SDK) | included above | Medium |
| Cutover, monitoring, bug tail | 3–5 | Medium |
| **Total after Phase 0** | **18–33** | |

The page-porting line is the same in B and C because the components are already client components. The two options differ in where the server work lands.

## Migration risks

| Risk | Options | Likelihood / impact | Mitigation |
| --- | --- | --- | --- |
| Provider routes open to the internet after middleware changes | B, C | Medium / High (cost and abuse) | Phase 0 in-route checks; contract test that a signed-out POST returns 401 JSON |
| CSP breaks Clerk sign-up, Turnstile, Vapi or PostHog (has happened: `d5c9554`, `b8edac5`) | B, C (A on the Clerk upgrade) | High / High | Spike criterion; CSP report-only for one release before enforcing |
| Clerk Core 3 behavior changes in custom sign-in, sign-up and SSO flows | All | Medium / High | Upgrade separately from the framework change; test new, returning and canceled OAuth flows |
| Nitro RC or Vite 8 regressions in production | C | Medium / Medium | Pin exact versions; evaluate the Rsbuild + `srvx` alternative in the spike; keep the Next.js image ready to redeploy |
| SEO regression on `/` and `/pricing` | B (high), C (low) | — | HTML snapshot diff before JavaScript runs; compare Search Console baseline after cutover |
| Hidden TypeScript errors surface during the port | All | High / Medium | Phase 0 triage |
| Personalized HTML cached publicly once SSR moves | C | Low / High | `Cache-Control: private, no-store` on authenticated routes, as in the migration guide; verify through Cloudflare |
| Combined with the redesign, regressions can't be attributed | All | High if combined | Decision 4 |
| Rollback impossible to reproduce (untracked manifests, unpinned builds) | All | Medium / High | Phase 0 |

## Testable experiment

**Goal:** decide between A and C with evidence, within 3–5 days, without touching production.

**Scope:** a Start app in a separate directory, deployed as a second Deployment and Service on k3s under a staging host. It includes:

1. `/` (public, SSR, `head()` metadata, canonical) and `/sitemap.xml` and `/robots.txt` server routes.
2. `/sign-in` and `/sign-up` with Sorami's custom Clerk flows, plus `/sso-callback`.
3. `/study/words`: a protected route with `beforeLoad` + `auth()`, a typed search param for course and unit, a real Go call with a bearer token, and a submitted session.
4. `/api/chat`: a streaming server route using the Groq key, with in-route auth.
5. A global middleware producing the same CSP header as today, with a nonce passed to `ssr.nonce` and Clerk's `nonce` prop.
6. Sentry error capture with uploaded sourcemaps, and the PostHog proxy.

**Pass criteria (all required):**
- Email, Google and GitHub sign-up complete under the enforced CSP, with Turnstile, and no CSP violations reported in the console.
- The Phase 0 contract suite passes against both the Next.js and Start staging hosts: status, title, canonical, redirects, signed-out `/api/chat` returns 401 JSON, and the study session persists correctly after reload.
- The image builds from a lockfile, starts under the existing container limits, and rolls out and back with `kubectl rollout undo` on the single k3s node without exceeding capacity (see `2933966`).
- First-load JS and time to interactive on `/study/words` are no worse than today on a mid-range phone profile.
- The Sentry event resolves to source lines.

**Kill criteria:** any item above blocked for more than one day without a documented fix, or a CSP that can only work with `'unsafe-inline'` scripts. If the spike fails, choose A. If it passes, compare the spike code's maintainability against A's remaining list, then decide.

## Rollback

- **A:** standard image rollback (`kubectl rollout undo`). Only safe after Phase 0 pins builds and versions the manifests.
- **C:** run Start and Next.js side by side behind the same ingress host. Cut over by switching the ingress `/` backend; route-by-route cutover is possible because both apps call the same Go API with the same Clerk session. Rolling back means pointing the ingress back. Clerk sessions are hosted by Clerk, so both apps share them, but verify cookie domain and `__session` handling on the staging host. Keep the database schema unchanged during cutover, as the migration guide advises. Keep the Next.js image and manifest for at least two release cycles.
- **B:** as C for the frontend, plus each relocated backend handler needs its own rollback (feature-flag the new endpoint or keep the Next.js handler live until parity is shown).

## Recommendation

This is a recommendation on **process**, not a design choice:

1. **Do Phase 0 first, whatever the option.** It fixes a live security bug, makes builds and rollbacks reproducible, and produces the contract tests every option needs. It is worthwhile even if nothing else changes.
2. **Drop Option B unless Ali answers "no" to Decision 1 and "Go or Python" to Decision 2.** Otherwise it costs the most and removes capabilities Sorami uses.
3. **Choose between A and C with the spike, not by preference.** Sorami's light use of Next.js makes C feasible at a moderate cost (≈18–33 days after Phase 0). For the same reason C offers no big win beyond typed routing and Vite. A is cheaper (≈3.5–10 days) and keeps the strict CSP for free. If the redesign is going to rewrite most pages anyway, the page-porting cost in C largely overlaps with that work, which favors C. That only holds if the framework change ships and is verified **before** the redesign changes behavior (Decision 4).
4. **Keep each change separate:** the Clerk Core 3 upgrade, the framework change and the learner redesign should each ship and be verified on their own.

## Sources

Primary documentation and source, retrieved 12 December 2026:

- TanStack Start: [Migrate from Next.js](https://tanstack.com/start/latest/docs/framework/react/migrate-from-next-js) ([source](https://github.com/TanStack/router/blob/main/docs/start/framework/react/migrate-from-next-js.md); [runnable example](https://github.com/TanStack/router/tree/main/examples/react/start-next-migration))
- TanStack Start: [Overview](https://tanstack.com/start/latest/docs/framework/react/overview) (stability; "Start or just Router?"), [Migrate from the Release Candidate](https://github.com/TanStack/router/blob/main/docs/start/framework/react/migrate-from-release-candidate.md) (1.169 first stable; Vite 8), [Start vs Next.js](https://github.com/TanStack/router/blob/main/docs/start/framework/react/start-vs-nextjs.md)
- TanStack Start guides: [SEO](https://github.com/TanStack/router/blob/main/docs/start/framework/react/guide/seo.md), [SPA mode](https://github.com/TanStack/router/blob/main/docs/start/framework/react/guide/spa-mode.md), [Middleware](https://github.com/TanStack/router/blob/main/docs/start/framework/react/guide/middleware.md) (global middleware, CSRF), [Hosting](https://github.com/TanStack/router/blob/main/docs/start/framework/react/guide/hosting.md) (Nitro, Node/Docker), [Authentication](https://github.com/TanStack/router/blob/main/docs/start/framework/react/guide/authentication.md), [Selective SSR](https://github.com/TanStack/router/blob/main/docs/start/framework/react/guide/selective-ssr.md), [Import protection](https://github.com/TanStack/router/blob/main/docs/start/framework/react/guide/import-protection.md)
- TanStack Router `ssr.nonce` option: [router-core/src/router.ts](https://github.com/TanStack/router/blob/main/packages/router-core/src/router.ts)
- Clerk: [TanStack React Start quickstart](https://clerk.com/docs/tanstack-react-start/getting-started/quickstart) (`src/start.ts` with `createCsrfMiddleware` + `clerkMiddleware()`, `beforeLoad` protection), [`@clerk/tanstack-react-start` README](https://github.com/clerk/javascript/blob/main/packages/tanstack-react-start/README.md) (requires Start ≥ 1.168.10, Router ≥ 1.170.7), [TanStack `clerkMiddleware` source](https://github.com/clerk/javascript/blob/main/packages/tanstack-react-start/src/server/clerkMiddleware.ts) (no CSP option) vs [Next.js `clerkMiddleware` source](https://github.com/clerk/javascript/blob/main/packages/nextjs/src/server/clerkMiddleware.ts) (`contentSecurityPolicy`)
- Next.js: [proxy.js file convention](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) (middleware deprecated and renamed)
- npm registry `latest` on 12 December 2026: `@tanstack/react-start` 1.170.1, `@tanstack/react-router` 1.171.0, `@clerk/tanstack-react-start` 1.7.32, `@clerk/react` 6.22.1, `@clerk/nextjs` 7.15.0, `next` 16.5.1, `vite` 8.4.2, `nitro` 3.0.261211-rc, `@sentry/tanstackstart-react` 11.27.0

Reproduce the code counts from the repository root:

```sh
cd lang-portal/frontend
grep -rl "use client" app components hooks stores lib | wc -l
grep -rlE "from ['\"]next/" app components hooks stores lib services | wc -l
grep -rhoE "from ['\"]next/[^'\"]+['\"]" app components hooks stores lib services middleware.ts | sort | uniq -c
find app -name page.tsx | wc -l; find app/api -name route.ts | wc -l
grep -n "grammar/:id\|grammar/recent\|users/:id/settings" ../internal/server/routes.go
```
