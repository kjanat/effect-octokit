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
  echo "{\"_npmUser\":{\"trustedPublisher\":{\"id\":\"github\"}},\"dist\":{\"integrity\":\"sha512-$digest\",\"attestations\":{\"provenance\":{\"predicateType\":\"slsa\"}}}}"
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
    'api -X POST repos/example/test/releases '*)
      touch "$root/draft"
      echo '{"id":1,"tag_name":"v1.2.3","draft":true,"assets":[]}' ;;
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
# Even if list reads lag, the first upload must use the creation response.
[[ $(grep -c -- '--paginate' "$RUNNER_TEMP/log") == 1 ]]
grep -q 'uploads.github.com/repos/example/test/releases/1/assets' "$RUNNER_TEMP/log"
rm "$RUNNER_TEMP/fail"
reconcile
[[ -f $RUNNER_TEMP/live ]]
reconcile
rm "$RUNNER_TEMP/live"
reconcile
[[ $(grep -c 'POST repos/example/test/releases ' "$RUNNER_TEMP/log") == 1 ]]
[[ $(grep -c 'POST .*uploads.github.com' "$RUNNER_TEMP/log") == 2 ]]
[[ $(grep -c 'PATCH ' "$RUNNER_TEMP/log") == 2 ]]
echo changed > "$RUNNER_TEMP/upload"
if reconcile; then exit 1; fi

# A valid signature alone cannot establish that the package belongs to this commit.
# Supply the verified payload boundary here. The production script uses the Sigstore CLI.
npm() { [[ $* == *'sigstore verify'* ]]; }
curl() {
  jq -cn --arg commit "$fixture_commit" --arg digest "$fixture_digest" '
    "https://github.com/example/test" as $repo |
    "refs/tags/v1.2.3" as $ref |
    "https://slsa.dev/provenance/v1" as $type |
    {predicateType:$type,subject:[{name:"pkg:npm/%40kjanat/effect-octokit@1.2.3",digest:{sha512:$digest}}],
     predicate:{buildDefinition:{externalParameters:{workflow:{ref:$ref,repository:$repo,path:".github/workflows/release.yml"}},
      resolvedDependencies:[{uri:("git+"+$repo+"@"+$ref),digest:{gitCommit:$commit}}]}}} |
    {attestations:[{predicateType:$type,bundle:{dsseEnvelope:{payload:(tojson|@base64)}}}]}'
}
export -f npm curl
fixture_digest=$(sha512sum "$ball" | cut -d' ' -f1)
export fixture_digest fixture_commit=abc SOURCE_SHA=abc GITHUB_REPOSITORY=example/test
bash tools/verify-provenance.sh
if fixture_commit=bad bash tools/verify-provenance.sh; then exit 1; fi
if fixture_digest=bad bash tools/verify-provenance.sh; then exit 1; fi

gh() { echo 1471750563; }
beepboop() {
  if [[ $1 == secrets ]]; then
    echo "{\"grants\":$grants}"
  else
    echo "[{\"repository\":\"kjanat/effect-octokit\",\"stream\":\"main\",\"operation\":\"observe-release\",\"state\":\"succeeded\",\"runId\":49351413258,\"publications\":[
      {\"manager\":\"npm\",\"name\":\"@kjanat/effect-octokit\",\"version\":\"0.8.0\",\"outcome\":\"succeeded\"},
      {\"manager\":\"github-release\",\"name\":\"kjanat/effect-octokit\",\"version\":\"v0.8.0\",\"outcome\":\"$outcome\"}
    ]}]"
  fi
}
export -f gh beepboop
export grants='[]' outcome=succeeded
bash tools/check-release-observation.sh 0.8.0 49351413258
if outcome=pending bash tools/check-release-observation.sh 0.8.0 49351413258; then exit 1; fi
if grants='[{"repositoryId":1471750563,"alias":"npm-token"}]' bash tools/check-release-observation.sh 0.8.0 49351413258; then exit 1; fi
