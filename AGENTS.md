# Sorami

Sorami is a Japanese study platform for first-time learners and people preparing for the JLPT. Keep the behavior of existing deep links, learner history and study tools visible in the [feature inventory](docs/rebuild/feature-parity.md). The HTML in design/sorami records design exploration. The production source lives in lang-portal.

## Architecture

- Use Next.js App Router and TanStack Query in lang-portal/frontend. The signed-in shell scopes its query cache to the active Clerk user. Scope any other personal caches or drafts too.
- Go in lang-portal owns learner data, grading, subscription policy, review scheduling and PostgreSQL. Inspect the schema and current callers before changing contracts. Verify ownership with two learners.
- The agent service builds study plans with LangGraph. The writing-practice service handles Japanese handwriting and OCR. Their separately deployed auth modules share an offline contract test.
- The Next proxy forwards verified Clerk tokens to configured service origins. Keep secrets and provider calls server-side. OpenAI handles Ask Mochi and speech illustrations. Groq handles the seven-mode Chat tutor, speech transcription and analysis. Handwriting OCR and voice conversations have separate integrations.

## Authentication and persistence

- Require Clerk on every protected path. Keep the public route list explicit in lang-portal/frontend/proxy.ts. Keep the strict nonce policy, redirect validation and no-index headers for private pages.
- Verify Clerk JWTs against cached keys from configured HTTPS endpoints. Never derive the trusted key location from a token. Do not add a fallback user, even in development.
- Preserve owner-scoped writes, check paid access on the server, and keep grades bound to the original questions. Retried submissions must not double-count progress.
- Add new migrations under lang-portal/internal/database/migrations. Never edit existing migrations. Use disposable databases and synthetic fixtures for destructive setup or test commands.
- Keep real credentials, learner data, uploads and provider prompts out of logs, Git, browser bundles and test fixtures.

## Design and verification

- Remove obsolete implementations as features move. Keep explanations in the documentation and make the code self-explanatory. Preserve required tool directives, migrations and licenses.
- Follow the [design language](SORAMI_DESIGN_LANGUAGE.md) and current component patterns. Use the shared shell, one clear study surface, theme tokens and accessible controls. Check phone and desktop layouts, keyboard use, light and dark themes and reduced motion.
- Use the pinned pnpm lockfile. Follow the [verification guide](docs/rebuild/verification.md) and run the checks relevant to the changed flows. Keep TypeScript checking enabled in production builds.
- Clearly identify tests that simulate authentication, billing or providers. Never use production credentials in the offline suites.
