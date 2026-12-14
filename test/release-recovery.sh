#!/usr/bin/env bash
# Run the real reconciliation script with local doubles for GitHub and npm.
set -euo pipefail
RUNNER_TEMP=$(mktemp -d)
export RUNNER_TEMP GH_REPO=example/test TAG_OBJECT=abc BEEPBOOP_RELEASE_TAG=v1.2.3
trap 'rm -rf "$RUNNER_TEMP"' EXIT
mkdir "$RUNNER_TEMP/npm"
ball="$RUNNER_TEMP/npm/effect-octokit-1.2.3.tgz"
echo original > "$ball"
digest=$(openssl dgst -sha512 -binary "$ball" | openssl base64 -A)
export digest
curl() {
  echo "{\"dist\":{\"integrity\":\"sha512-$digest\",\"attestations\":{\"provenance\":{\"predicateType\":\"slsa\"}}}}"
}
gh() {
  local root=$RUNNER_TEMP assets='[]' draft=true
  echo "$*" >> "$root/log"
  case "$*" in
    *git/ref/*) echo abc ;;
    *--paginate*)
      if [[ ! -f $root/draft ]]; then echo '[]'; return; fi
      if [[ -f $root/live ]]; then draft=false; fi
      if [[ -f $root/upload ]]; then assets='[{"id":2,"name":"effect-octokit-1.2.3.tgz"}]'; fi
      echo "[{\"id\":1,\"tag_name\":\"v1.2.3\",\"draft\":$draft,\"assets\":$assets}]" ;;
    'release create '*) touch "$root/draft" ;;
    *'POST '*)
      if [[ -f $root/fail ]]; then exit 1; fi
      cp "$ball" "$root/upload"
      echo '{"id":2}' ;;
    *'application/octet-stream'*) cat "$root/upload" ;;
    *'PATCH '*) touch "$root/live" ;;
    *) exit 2 ;;
  esac
}
export -f gh curl
reconcile() { bash tools/reconcile-release.sh; }
touch "$RUNNER_TEMP/fail"
if reconcile; then exit 1; fi
[[ -f $RUNNER_TEMP/draft && ! -f $RUNNER_TEMP/live ]]
rm "$RUNNER_TEMP/fail"
reconcile
[[ -f $RUNNER_TEMP/live ]]
reconcile
rm "$RUNNER_TEMP/live"
reconcile
[[ $(grep -c 'release create' "$RUNNER_TEMP/log") == 1 ]]
[[ $(grep -c 'POST ' "$RUNNER_TEMP/log") == 2 ]]
[[ $(grep -c 'PATCH ' "$RUNNER_TEMP/log") == 2 ]]
echo changed > "$RUNNER_TEMP/upload"
if reconcile; then exit 1; fi
