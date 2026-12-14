#!/usr/bin/env bash
set -euo pipefail

root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
curl -fsSL --retry 5 --retry-all-errors "https://pkg.pr.new/@kjanat/effect-octokit@${1:?commit required}" -o "$root/preview.tgz"
for runtime in bun node; do
  mkdir "$root/$runtime"
  cd "$root/$runtime"
  echo '{"private":true,"type":"module"}' > package.json
  if [[ $runtime == bun ]]; then
    bun add --ignore-scripts ../preview.tgz effect@4
  else
    npm install --ignore-scripts --no-audit --no-fund ../preview.tgz effect@4
  fi
  echo 'import { boundedErrorBody } from "@kjanat/effect-octokit/transport"; boundedErrorBody({ maxBytes: 32 })' > smoke.mjs
  "$runtime" smoke.mjs
done
