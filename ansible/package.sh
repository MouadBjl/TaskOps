#!/usr/bin/env bash
set -euo pipefail
[[ ${VERSION:-} =~ ^[0-9a-f]{40}$ ]]
mkdir -p release
cp docker-compose.yml single.ini release/
cd release
printf '%s\n' "$VERSION" > VERSION
docker image save "taskops-api:$VERSION" "taskops-web:$VERSION" | gzip -1 > "images-$VERSION.tar.gz"
sha256sum "images-$VERSION.tar.gz" docker-compose.yml single.ini VERSION > SHA256SUMS
sha256sum --check SHA256SUMS
