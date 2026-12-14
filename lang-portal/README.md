# Sorami portal

The [Next.js client and server routes](frontend) call the [Go API](internal/server/routes.go). Go stores learner data and grades sessions in PostgreSQL. The [repository setup](../README.md) covers the private environment file and optional Python services.

## Development

Use Go 1.24 or later, Node 24, pnpm 10.19, Just and Docker. Run these commands in this directory for a new local database with a configured Japanese seed bundle.

```sh
just docker-up
just db-migrate-up
just db-seed
(cd frontend && pnpm install --frozen-lockfile)
```

Run `just dev-backend` and `just dev-frontend` in separate terminals. Configure the same Clerk development instance in each service. The API verifies tokens using the configured issuer and JWKS endpoint. Never use a fallback account.

## Data and releases

- Use `just db-migrate-status` to inspect migration state. Add migrations in [internal/database/migrations](internal/database/migrations).
- Both `just db-reset` and `just db-setup` remove the database volume. Reserve them for disposable local databases.
- Use `just --list` for available commands. See the [verification guide](../docs/rebuild/verification.md) for the offline suites and release sequence.
- The [feature inventory](../docs/rebuild/feature-parity.md) covers prior page patterns and contracts. The [design guide](../SORAMI_DESIGN_LANGUAGE.md) covers the shared shell and study interactions.
