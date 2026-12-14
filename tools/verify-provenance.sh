#!/usr/bin/env bash
# Verify the signed statement before requesting write access to the release.
set -euo pipefail

tag=${BEEPBOOP_RELEASE_TAG:?}
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
version=${tag#v}
ball="$RUNNER_TEMP/npm/effect-octokit-$version.tgz"
bundle=$(mktemp)
trap 'rm -f "$bundle"' EXIT
# npm can serve the package before the attestation has propagated.
if ! curl -fsS --retry 12 --retry-delay 10 --max-time 20 --retry-max-time 150 --retry-all-errors "https://registry.npmjs.org/-/npm/v1/attestations/@kjanat%2feffect-octokit@$version" |
  jq -e '[.attestations[] | select(.predicateType == "https://slsa.dev/provenance/v1")] | select(length == 1) | .[0].bundle' > "$bundle"; then
  echo "Could not retrieve exactly one npm provenance bundle for $tag." >&2
  exit 1
fi

repo="https://github.com/${GITHUB_REPOSITORY:?}"
workflow=.github/workflows/release.yml
ref="refs/tags/$tag"
npm exec --yes --ignore-scripts --package=@sigstore/cli@0.11.2 -- sigstore verify "$bundle" \
  --certificate-identity-uri "$repo/$workflow@$ref" \
  --certificate-issuer https://token.actions.githubusercontent.com

digest=$(sha512sum "$ball" | cut -d' ' -f1)
jq -e --arg digest "$digest" --arg commit "${SOURCE_SHA:?}" --arg ref "$ref" \
  --arg repo "$repo" --arg path "$workflow" --arg package "pkg:npm/%40kjanat/effect-octokit@$version" '
  .dsseEnvelope.payload | @base64d | fromjson |
  .predicate.buildDefinition as $build |
  .predicateType == "https://slsa.dev/provenance/v1" and
  any(.subject[]; .name == $package and .digest.sha512 == $digest) and
  $build.externalParameters.workflow == {ref:$ref,repository:$repo,path:$path} and
  any($build.resolvedDependencies[]; .uri == ("git+" + $repo + "@" + $ref) and .digest.gitCommit == $commit)
' "$bundle" >/dev/null || { echo 'npm provenance does not match the release artifact and tag commit.' >&2; exit 1; }
