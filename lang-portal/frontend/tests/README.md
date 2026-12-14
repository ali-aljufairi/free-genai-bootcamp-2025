# Sorami browser checks

For the offline suite, see [verification and release notes](../../../docs/rebuild/verification.md). Run `pnpm test:offline` for contracts, client and route checks, then `pnpm test:browser` against a production build with synthetic settings. The [signed-in fixture](signed-in/README.md) describes which services are simulated.

## Clerk development instance

The separate `pnpm test` command runs [auth.spec.ts](auth.spec.ts). It launches a development server at localhost on port 3000 and uses Clerk’s testing token. Use a development instance only. Set `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` for that instance in the private .env.test file and keep the same instance configured for the site. Stop unrelated servers on that port first.

```sh
pnpm exec playwright install
pnpm test --project=chromium
pnpm test
```

The browser projects cover the signed-out redirect, preserving a return link during signup, Clerk widget rendering, health and phone layout.

## Signed-in learner

[learner.spec.ts](learner.spec.ts) is opt-in. Use a disposable local PostgreSQL database with pgvector, all migrations and the Japanese course bundle. Run Go and the handwriting API locally. Set `GO_BACKEND_URL` and `WRITING_SERVICE_URL` for Next, and use the same Clerk development instance in all services. If you restrict authorized parties, allow the exact local site origin. Keep production keys and live learner databases out of this test.

```sh
SORAMI_TEST_LEARNER=1 pnpm exec playwright test tests/learner.spec.ts --project=chromium --workers=1
```

The test creates a temporary Clerk development user with a test email and Pro metadata, then signs in with the Clerk testing helper. It opens all ten activities, checks Japanese reading passages, saves four practice scores, checks dashboard history after a reload, loads a handwriting prompt and plays Word Builder at all five levels. It leaves provider actions untouched. The test removes its Clerk user in a finally block. Discard the local database afterward to remove the synthetic learning history. MFA, OAuth, billing and paid provider output require separate staging checks.
