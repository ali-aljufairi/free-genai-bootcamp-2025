#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../lang-portal"
go build ./...
go vet ./...

POSTGRES_PASSWORD="$(openssl rand -hex 24)"
export POSTGRES_PASSWORD
container="$(docker run --pull=never --rm --detach --tmpfs /var/lib/postgresql/data \
  --publish 127.0.0.1::5432 --env POSTGRES_PASSWORD postgres:17-alpine)"
trap 'docker rm -f "$container" >/dev/null' EXIT
endpoint="$(docker port "$container" 5432/tcp)"
[[ "$endpoint" =~ ^127\.0\.0\.1:[0-9]+$ ]]
for _ in {1..60}; do
  if docker exec "$container" pg_isready -q -U postgres -h 127.0.0.1; then break; fi
  sleep 0.2
done
docker exec "$container" pg_isready -q -U postgres -h 127.0.0.1
export SORAMI_TEST_DSN="postgres://postgres:$POSTGRES_PASSWORD@$endpoint/postgres?sslmode=disable"
unset POSTGRES_PASSWORD
export SORAMI_DASHBOARD_TEST_DSN="$SORAMI_TEST_DSN"
go test -count=1 ./...
go test -tags=quiz_postgres -count=1 ./internal/handlers/quiz
