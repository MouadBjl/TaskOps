#!/bin/bash
set -euo pipefail
node --check web/ui.js
node --experimental-test-coverage --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=lcov --test-reporter-destination=coverage.info api/*.test.mjs
export DB_PASSWORD=$(openssl rand -hex 24)
export PORT=18088
export COMPOSE_PROJECT_NAME=taskopsci
trap 'docker compose down -v --remove-orphans' EXIT
docker compose config -q
docker compose up -d --build --wait --wait-timeout 180
node smoke.mjs
