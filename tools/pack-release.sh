#!/usr/bin/env bash
# Bun resolves catalog: ranges. npm packs the resulting directory in its release format.
set -euo pipefail
artifact=$(realpath -m "${1:?pass an output tarball path}")
staging=$(mktemp -d)
trap 'rm -rf -- "$staging"' EXIT
bun pm pack --filename "$staging/bun.tgz" --quiet
tar -xzf "$staging/bun.tgz" -C "$staging"
cd "$staging/package"
filename=$(npm pack --workspaces=false --ignore-scripts --silent --pack-destination "$staging")
mv -- "$staging/$filename" "$artifact"
