# Sorami · 空見

[Visit Sorami](https://sorami.aljufairi.org) · [Design language](SORAMI_DESIGN_LANGUAGE.md) · [Feature inventory](docs/rebuild/feature-parity.md) · [Testing and release notes](docs/rebuild/verification.md)

Sorami teaches Japanese from the five vowel sounds through JLPT N1. The public lessons include pronunciation, examples and a short quiz. Signed-in learners can set a level and daily target, practice course vocabulary, organize groups and track activity. Study plans unlock additional vocabulary, grammar, reading, writing, conversation and review tools.

## Where the code lives

| Location | Responsibility |
| --- | --- |
| [Frontend](lang-portal/frontend) | Next.js, React and TanStack Query. Marketing, public lessons, onboarding, study UI, account, billing and authenticated provider routes |
| [Portal API](lang-portal) | Go, Clerk, learner data, subscription policy, study sessions, grading and spaced review |
| [Database](lang-portal/internal/database/migrations) | PostgreSQL schema and additive Goose migrations |
| [Study planner](agent) | FastAPI, LangGraph and optional email delivery |
| [Handwriting](writing-practice) | FastAPI, handwriting recognition and feedback |

The [release guide](docs/rebuild/verification.md) covers the browser, database and service checks.

## Local development

Install Go, Node 24, pnpm 10.19, Docker and Just. Use uv for the Python services. Run `just doctor` to check the core tools. A local Clerk development instance and PostgreSQL with the project extensions are required for signed-in use.

For a new development checkout, `just secrets-template` writes a template under `~/.secrets/sorami`. Populate that directory’s private .env file with development credentials, then run `just init`. When the private file exists, init regenerates the four service environment files. Keep an existing configuration safe before replacing it.

For an empty local database, configure the seed bundle first, then use the following commands from the repository root.

```sh
cd lang-portal
just docker-up
just db-migrate-up
just db-seed
cd frontend
pnpm install --frozen-lockfile
```

Run `just dev-backend` and `just dev-frontend` from lang-portal in separate terminals. The backend uses Air. Run these optional services in separate terminals from the repository root when working on their features.

```sh
(cd writing-practice && uv run --frozen uvicorn api:api --reload --port 8001)
(cd agent && uv run --frozen uvicorn api:api --reload --port 8002)
```

To run the portal containers against the local database, start the database with `just docker-up` from lang-portal first. The Compose projects share its sorami-network network. In lang-portal run `docker compose --env-file .env --env-file frontend/.env up --build`. Start the agent and writing-practice Compose projects separately for the planner and handwriting tools. Keep the development instance, public URL and ports aligned.

Use development Clerk issuer and JWKS configuration consistently across services. A deployed frontend needs its private runtime credentials and a trusted Go backend URL. See the [verification guide](docs/rebuild/verification.md) for provider configuration and release order.

## Operations

The public metrics script in the root layout is scoped to the home and pricing paths. PostHog and Sentry have separate configurations. The versioned [Kubernetes example](k8s/example.yaml) is a reference. Private deployment files and secrets stay outside version control. The frontend deployment workflow runs on matching pushes to main or manual dispatch.
