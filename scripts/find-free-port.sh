#!/usr/bin/env bash
set -euo pipefail
base=${1:-8080}
port=$base
while lsof -i:"$port" >/dev/null 2>&1; do
    port=$((port + 1))
done
echo "$port"
