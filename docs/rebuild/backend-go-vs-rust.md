# Backend: stay on Go, repair Go, or rewrite in Rust

The review covered the **whole Sorami backend** on 12 December 2026. It used local `main` at `2933966`, six commits behind the redesign baseline at `origin/main` (`6f0b5f4`). A comparison confirmed identical Go, SQL, Python and Next API handler sources. The later changes include frontend middleware, layout and deployment files. Use the [ecosystem assessment](./tanstack-ecosystem.md) for frontend decisions. Nothing live was called. The offline checks were `go build ./...` and `go vet ./...` (both pass) and `go test ./...` (the only real tests need a Postgres instance and fail without one, see [Tests](#tests-and-operations)). No benchmarks were run, and none are quoted.

## Verdict

**Keep Go and repair it in place. Don't rewrite in Rust.** Keep Python only until the redesign decides whether the learning-plan and handwriting features survive. Keep TypeScript as a thin server layer, whatever React framework you choose.

The reasons, in order of weight:

1. **The backend's problems are about correctness and safety, not speed.** Grading checks answers against a different, re-randomised question set. One learner can read or write another learner's settings. Two Python services accept tokens signed by any issuer. A rewrite in any language would carry these bugs across unless the rules are fixed first, and once they're fixed in Go, the reason to rewrite is mostly gone.
2. **The review identified no measured CPU bottleneck.** The reviewed paths depend heavily on SQL and remote services. Profile them under representative load before attributing time to the Go runtime.
3. **Postgres already owns substantial learning logic.** There are 36 migrations, 11.1k lines of SQL and around 40 PL/pgSQL functions ([migrations](../../lang-portal/internal/database/migrations)). Go is a thin layer over Postgres. A rewrite moves only the thin layer.
4. **You can read and change Go today.** Go has an official Clerk SDK, which is already in [go.mod](../../lang-portal/go.mod) and [used for subscriptions](../../lang-portal/internal/services/subscription_service.go). Clerk lists Rust only under "community-maintained SDKs" (`clerk-rs`) ([clerk.com/docs](https://clerk.com/docs), checked 12 Dec 2026). A switch would also mean learning to review ownership and lifetime choices in Rust. Compare a representative change in both languages before assuming either is easier to maintain.

## What the backend actually is

| Part | Size (main) | Role | Bottleneck |
| --- | --- | --- | --- |
| Go API, `lang-portal/internal` + `cmd/api` | ~11–12k lines on the request path. 15.2k in total, which includes seed, migrate and validate (~2.2k), tests (~0.5k) and dead code (~1k) | Fiber + GORM. Auth, content, search, groups, settings, flashcards, grammar and reading quizzes, Word Builder, dashboard, chat, speech and companion saves, subscription usage | Postgres queries. Clerk API on first login |
| PostgreSQL schema | 36 migrations, 11.1k lines | Content, JLPT, SRS (`get_due_items`, `end_study_session` …), trigram search indexes | Itself (`ORDER BY RANDOM()`, `COUNT` + `ILIKE`) |
| Next.js server routes | ~970 lines in [app/api](../../lang-portal/frontend/app/api) | Proxies to Go, agent and writing. Groq chat, Whisper transcription, Gemini images, Clerk billing cancel | LLM providers |
| Python agent (planner) | ~3.7k lines in [agent](../../agent) | LangGraph → Groq, Tavily, YouTube, email. Gets learner data from Go | LLM and search providers |
| Python writing-practice | ~2.7k lines (incl. tests) in [writing-practice](../../writing-practice) | FastAPI. Google Cloud Vision OCR, Groq feedback, PIL/numpy pre-processing | Vision and Groq |
| Seed/import job | [cmd/seed](../../lang-portal/cmd/seed) (~1.9k) | One-off data load | Disk and DB, run rarely |

Shipped request flow: browser → Next middleware (Clerk session) → [Next proxy](../../lang-portal/frontend/lib/api-proxy.ts) → Go → Postgres. Separate Next catch-all proxies forward to [agent](../../lang-portal/frontend/app/api/agent/[...path]/route.ts) on 8002 and [writing](../../lang-portal/frontend/app/api/writing/[...path]/route.ts) on 8001. Everything deploys to one K3s cluster over Tailscale ([API deploy](../../.github/workflows/lang-portal-api-deploy.yml#L105-L152)).

## What to profile first

These are hypotheses from source inspection. Collect timings for each stage before ranking the bottlenecks.

- **Network and providers.** Chat, transcription, images ([app/api](../../lang-portal/frontend/app/api)), handwriting OCR ([core.py#L296-L329](../../writing-practice/core.py#L296-L329)), Groq feedback ([core.py#L552](../../writing-practice/core.py#L552)), and the planner graph ([graph.py](../../agent/graph.py)). No language choice changes these.
- **Database.** Quiz selection uses `ORDER BY RANDOM()` over whole candidate sets ([reading_generation.go#L86](../../lang-portal/internal/handlers/reading/reading_generation.go#L86), [grammar_generation.go#L89](../../lang-portal/internal/handlers/grammar/grammar_generation.go#L89)). Search runs `COUNT` plus `ILIKE '%q%'` across three columns ([content_search_handlers.go#L159](../../lang-portal/internal/handlers/content_search_handlers.go#L159)), and the kanji `heisig_en ILIKE` has no trigram index (word columns do, [00004_content_tables.sql#L46-L50](../../lang-portal/internal/database/migrations/00004_content_tables.sql#L46-L50)). Kanji fallback lookups can run per row ([kanji_store.go](../../lang-portal/internal/repositories/kanji_store.go)). With small tables and few users this is fine. It is also the first thing to grow.
- **Extra hops.** Browser → Next → Go → Postgres, and Python → Go `/users/me` on every planner request ([agent/auth.py#L162-L229](../../agent/auth.py#L162-L229)).
- **CPU in Go.** RS256 verification against a cached JWKS, GORM reflection, JSON encoding, and the Word Builder set intersection ([word_builder_word_computation.go](../../lang-portal/internal/handlers/word_builder/word_builder_word_computation.go), already cached in Valkey). No code path parses media, tokenises Japanese at runtime or does numeric work. [dictionary_parser.go](../../lang-portal/internal/services/dictionary_parser.go) is the only parser, and nothing calls it.
- **Python concurrency (a real latency risk, simple to fix).** Every FastAPI endpoint is `async def` but calls blocking `requests`, Groq and Vision clients ([writing-practice/api.py#L136-L349](../../writing-practice/api.py#L136-L349), [agent/api.py#L113-L175](../../agent/api.py#L113-L175)). Uvicorn runs a single worker ([agent Dockerfile](../../agent/Dockerfile), [writing Dockerfile](../../writing-practice/Dockerfile)). One slow LLM call therefore stalls every other request to that service. The fix is to declare those endpoints with plain `def` so they run in a threadpool, or to use async clients. It's a Python fix, not a language change.

## High-priority fixes, independent of language

Ordered by risk. None of these needs Rust, and each would also be needed after a rewrite.

### P0: security and data integrity

1. **Settings IDOR.** `GET/PUT /api/langportal/users/:id/settings` reads the ID from the URL and never compares it with the caller ([routes.go#L117-L118](../../lang-portal/internal/server/routes.go#L117-L118), [user_handlers.go#L249-L300](../../lang-portal/internal/handlers/user/user_handlers.go#L249-L300)). Any signed-in learner can read or overwrite anyone's settings, including `srs_reset_at`. Fix: use `c.Locals("user_id")` and drop `:id`, or return 403 when they differ.
2. **Python services trust the token's own issuer.** If the `kid` is unknown, both services fetch `{iss}/.well-known/jwks.json` from the **unverified** token and accept a signature made with that key ([agent/auth.py#L117-L136](../../agent/auth.py#L117-L136), [writing-practice/auth.py#L58](../../writing-practice/auth.py#L58) and [#L152-L173](../../writing-practice/auth.py#L152-L173)). Anyone who can reach the services can mint an "authenticated" token from a JWKS they host. The server also performs an outbound GET to an attacker-chosen host (SSRF). Planner data still goes through Go, which rejects the forged token. Handwriting feedback, though, spends Vision and Groq money without that check. How severe this is depends on whether 8001 and 8002 are reachable outside the cluster, and the cluster manifests aren't in the repo. Fix: pin the issuer and JWKS URL from configuration, allow only RS256, check `azp`, and delete the fallback.
3. **Go auth can be turned off by configuration.** If Clerk fails to initialise and `APP_ENV` isn't exactly `prod`, routes fall back to `user_id=1`. If `APP_ENV=prod`, **no middleware is mounted at all** ([routes.go#L55-L72](../../lang-portal/internal/server/routes.go#L55-L72)). Fix: exit at startup when Clerk config is missing, and keep the dev user behind an explicit dev-only build flag.
4. **Unscoped legacy session routes.** `GET /study_sessions` returns every learner's sessions ([study_session_handlers.go#L367-L371](../../lang-portal/internal/handlers/session/study_session_handlers.go#L367-L371)). `GET /study_sessions/:id` and the review route don't check ownership either. Fix: delete them (the `word_review_items` table they expect doesn't exist), or scope them by user.
5. **Billing cancel without an ownership check.** Next cancels whatever `subscriptionItemId` the client sends ([subscription/cancel/route.ts#L15-L29](../../lang-portal/frontend/app/api/subscription/cancel/route.ts#L15-L29)). Fix: look up the caller's own subscription on the server and cancel only that one.
6. **Grading doesn't grade what was shown.** Reading and grammar store only a seed, regenerate questions with `rand.Seed` plus SQL `ORDER BY RANDOM()` (which the Go seed can't reproduce), and then overwrite each question's ID with its position ([reading_database.go#L90-L103](../../lang-portal/internal/handlers/reading/reading_database.go#L90-L103), [reading_handlers.go#L186-L207](../../lang-portal/internal/handlers/reading/reading_handlers.go#L186-L207)). So progress is written against IDs 1..N, not the real question rows. Fix: persist the issued questions and answer key with the session, the way flashcards already do.
7. **Non-atomic completion.** Only the groups code uses transactions ([groups_service.go#L54](../../lang-portal/internal/services/groups_service.go#L54)). Flashcard submit updates SRS, then fires a background goroutine, then closes the session ([flashcard_handlers.go#L113-L143](../../lang-portal/internal/handlers/flashcard/flashcard_handlers.go#L113-L143)). A retry double-counts and a crash leaves half-written rows. Fix: one transaction per submit, plus an idempotency key.

### P1: operability (about a day each)

- Postgres runs with `sslmode=disable` and no pool limits or timeouts. Fiber has no read or write timeouts ([main.go#L55-L57](../../lang-portal/cmd/api/main.go#L55-L57)).
- The production binary runs `lsof … | xargs kill -9` when the port is busy ([main.go#L76-L93](../../lang-portal/cmd/api/main.go#L76-L93)). That's a leftover from hot reload. Remove it.
- `/health` reports `healthy` even when the database ping fails ([server.go#L41-L54](../../lang-portal/internal/server/server.go#L41-L54)).
- The Dockerfile runs `go mod tidy` during the build, which makes builds non-reproducible. It also builds with `CGO_ENABLED=1` only because dead SQLite code is still imported ([Dockerfile#L11](../../lang-portal/Dockerfile#L11), [database.go](../../lang-portal/internal/database/database.go), [server/handlers.go](../../lang-portal/internal/server/handlers.go)). Delete the dead code and build static with CGO off.
- Auth logs the Clerk ID→user mapping, and on creation the email, at info level on every request ([auth_middleware.go#L250-L322](../../lang-portal/internal/server/auth_middleware.go#L250-L322)). The writing service logs the start of the `Authorization` header and the token ([writing-practice/auth.py#L127-L136](../../writing-practice/auth.py#L127-L136)).
- Next builds ignore type errors ([next.config.mjs#L140](../../lang-portal/frontend/next.config.mjs#L140)).
- Signed-in free users can call the LLM routes without any server-side quota.

### P2: consolidation that makes the code readable

- Eight copies of `getUserID` across handler packages. Make one helper in `internal/server` that returns `(int64, error)`.
- Two data-access styles: repositories in some places, direct GORM and raw SQL in handlers elsewhere (33 raw `Raw/Exec` calls). Pick one per area. For a SQL-heavy app that someone reads with AI help, **sqlc** (typed Go generated from `.sql` files) fits better than GORM. Adopt it one package at a time. Don't swap everything at once.
- Remove dead code: `dictionary_parser.go`, the SQLite `database` package, `server/handlers.go`, the 503 stubs, the legacy session handlers, and `agent/db` (direct psycopg2, imported by nothing).

## Options compared

Effort bands assume one developer working with AI assistance, part-time to full-time, keeping the same Postgres schema and Clerk, and at most a few dozen users. They cover building and verifying the change, not product redesign work. Treat them as rough planning ranges, not quotes.

| Option | What it means | Effort | Main risks | Verdict |
| --- | --- | --- | --- | --- |
| **A. Repair and consolidate in Go** | P0 → P1 → P2 above. Add contract tests and one auth helper, move to sqlc package by package, delete dead code | P0: 1–2 weeks. P1: 2–4 days. P2: 2–4 weeks, done incrementally | Low. Each step can ship and be rolled back on its own | **Recommended** |
| **B. Full Rust rewrite (Axum + sqlx)** | Re-implement ~11–12k lines of handlers, auth (JWKS, user mapping, Clerk API calls), subscriptions and Valkey caching. Keep the SQL | Parity: 8–16 weeks. Plus 2–4 weeks running both side by side and checking the data matches | High. Freezes features during the redesign. No first-party Clerk SDK. Current bugs get ported unless fixed first. Two backends in production during cutover | Not justified by any evidence in the repo |
| **C1. Hybrid: Go core, Rust for one component** | Rust only for a component that is measured to be CPU-bound (a runtime tokenizer, media or subtitle processing) | 1–3 weeks per component | Low if behind a clear interface | Hold until a profile shows it's needed. No such component exists today |
| **C2. Hybrid: Go core, fold Python into Go** | Port the planner (LangGraph → a plain Go sequence of Groq calls) and handwriting (Vision has an official Go client) | 1–2 weeks each | Medium. LangGraph and Python AI tooling are more convenient | Decide **after** the redesign. If either feature is cut, delete it instead |
| **C3. Hybrid: TypeScript server owns more** | Put entitlements, quotas and writes into TanStack Start or Next server functions | — | Two writers to the learner record. Framework lock-in for the data | Avoid. Keep TS for UI, auth-token forwarding and LLM streaming that writes nothing, or writes only through Go |

### Where each language belongs

- **Go:** the only writer to the learner record. It owns identity mapping, entitlements and quotas (move the subscription checks and billing cancel here), grading, SRS and search. This also keeps a Next → TanStack Start move cheap: the server layer you'd port stays small.
- **SQL/Postgres:** keep the schema and functions. Add migrations only.
- **TypeScript (Next or Start server functions):** streaming chat UX via the AI SDK, and proxying with the Clerk token. Call Go for quota checks and for any save.
- **Python:** only while LangGraph or Python-only SDKs pay for themselves. Both services are mostly HTTP glue around providers. Fix auth and blocking calls now. Port or delete them once the redesign settles which features stay.
- **Rust:** none today.

### If you were starting from scratch

With few users, one developer and a React front end, the simplest stack is **one TypeScript codebase** (TanStack Start server functions + Postgres via Drizzle or Kysely + Clerk), or **TypeScript UI + one Go API**. Either is reasonable. Rust would be the third choice: slower to iterate, with no first-party Clerk SDK and nothing CPU-bound to justify it. You aren't starting from scratch, though. You have working Go, a large SQL schema and Go auth, so the from-scratch "all TypeScript" option would cost a rewrite like option B for little gain. It's only worth revisiting if the redesign throws away most of the current features anyway.

## Tests and operations

- `go test ./...`: 23 of 26 packages have no tests. `internal/server` has a hello-world test ([routes_test.go](../../lang-portal/internal/server/routes_test.go)). The Word Builder tests fail without a live Postgres ([word_builder_word_computation_test.go#L13-L42](../../lang-portal/internal/handlers/word_builder/word_builder_word_computation_test.go#L13-L42)). The groups integration test skips silently when `DATABASE_URL` is unset ([groups_repository_test.go#L21](../../lang-portal/internal/test/groups_repository_test.go#L21)). Nothing tests auth, grading or ownership, which is exactly where the P0 bugs are.
- Python has tests only for writing-practice ([tests](../../writing-practice/tests)). The agent has none.
- Add before or alongside the P0 fixes: Go HTTP tests with `httptest` and a disposable Postgres (testcontainers or a CI service container) for two learners A and B, covering missing, expired and foreign-issuer tokens, A reading B's settings or sessions, submit retried twice, and grading against the shown questions. Add the same token tests for both Python services. These tests also act as a language-neutral spec, so if a rewrite ever happens it has something to match.

## Evidence that would change the decision

Measure before deciding anything else.

| Evidence | Where to get it | Would point to |
| --- | --- | --- |
| Go `pprof` CPU profile in which application code (not syscalls or DB waits) dominates p95 at real load | `net/http/pprof` on an internal port, or the Fiber pprof middleware | Optimise that function in Go first. Rust for that component only if it still misses budget |
| Go pod memory or CPU limits the K3s node | `kubectl top`, node metrics | Tune GORM, the pool and caching first. A language swap is a last resort |
| Slow requests trace to SQL | `pg_stat_statements`, `EXPLAIN ANALYZE` | Indexes, replacing `ORDER BY RANDOM()`, dropping `COUNT(*)`. Not a language change |
| A new in-process CPU feature (runtime Japanese tokenisation, subtitle or media work) | Fixture benchmarks on that feature | A Rust or Go component, decided by the benchmark ([media.md](media.md) has candidate budgets) |
| You find Rust code easier to review than Go after a real trial | Port one small handler (e.g. settings) to both, with tests | A personal-productivity argument, the only one that could support option B |
| The redesign drops most current features | Product decision | Re-open the from-scratch comparison. TypeScript-only becomes attractive |

## Recommended sequence

1. **Week 1:** P0 items 1–5 (auth and ownership), each with a two-learner test.
2. **Weeks 2–3:** P0 items 6–7 (persist the issued quiz, transactional idempotent submit), then the P1 operations list.
3. **During the redesign:** move entitlements and billing cancel into Go. Keep the TS server layer thin so Next vs TanStack Start stays a front-end decision.
4. **After the redesign:** delete or port the Python services, depending on which features survive. Move to sqlc package by package as you touch each area.
5. **Revisit Rust** only when a row in the table above fires.
