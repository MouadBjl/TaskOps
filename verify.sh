#!/bin/bash

set -euo pipefail

echo "===== Frontend syntax check ====="

node --check web/ui.js

echo "===== Automated tests ====="

node --experimental-test-coverage --test \
  --test-reporter=spec \
  --test-reporter-destination=stdout \
  --test-reporter=lcov \
  --test-reporter-destination=coverage.info \
  api/*.test.mjs

echo "===== Environment configuration ====="

export DB_PASSWORD=$(openssl rand -hex 24)
export PORT=18088
export VERSION=${VERSION:-local}
export COMPOSE_PROJECT_NAME=taskopsci

cleanup() {
    echo "===== Cleaning CI resources ====="
    docker compose down -v --remove-orphans
}

trap cleanup EXIT

echo "===== Docker Compose validation ====="

docker compose config -q

echo "===== Building Docker images ====="

docker compose build

echo "===== Starting containers ====="

docker compose up -d --no-build --wait --wait-timeout 180

docker compose ps

echo "===== Integration tests ====="

if [ "${TASKOPS_DIND:-false}" = "true" ]; then

    echo "Running integration tests inside Docker-in-Docker"

    WEB_CONTAINER=$(docker compose ps -q web)

    test -n "$WEB_CONTAINER"

    docker run --rm -i \
      --network "container:$WEB_CONTAINER" \
      -e PORT=80 \
      -e VERSION="$VERSION" \
      "taskops-api:$VERSION" \
      node --input-type=module < smoke.mjs

else

    echo "Running integration tests locally"

    node smoke.mjs

fi

echo "===== All tests passed successfully ====="
