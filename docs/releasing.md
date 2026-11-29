# Publishing a release

The root package is distributed as an npm tarball. Bun resolves the workspace catalogs first, then npm packs the resulting manifest and distribution files. CI publishes from the unpacked directory to a loopback registry and compares the uploaded bytes with the tarball. The site and research workspaces stay private.

Prepare the version in a pull request and let CI run the consumer, host and runtime checks. After merge, verify the **exact release commit** has a verified signature and is on `master`. GitHub's merge commit can have a different signature status from the PR head. For example, to release the current revision:

```sh
git switch master
git pull --ff-only
commit=$(git rev-parse HEAD)
test "$(gh api "repos/kjanat/effect-octokit/commits/$commit" --jq '.commit.verification.verified')" = true \
  && git tag -s "v$(node -p 'require("./package.json").version')" "$commit" -m "Release $(node -p 'require("./package.json").version')"
```

Push the approved version tag. The [release workflow](../.github/workflows/release.yml) verifies the tag against the manifest, checks the commit, builds the library and tests the packed artifact. It attaches that tarball to the GitHub Release. Use stable `vMAJOR.MINOR.PATCH` tags for this workflow.

## First npm publication

The release workflow publishes the verified tarball with npm trusted publishing. npm accepts a trusted publisher only for an existing package, so the first version publishes with the npm credential that Beepboop grants to this repository's `release` operation. After that version exists, add the GitHub Actions trusted publisher for owner `kjanat`, repository `effect-octokit` and workflow `release.yml` in the npm package settings. A retry checks the integrity of any version already on npm and compares any existing release asset before reusing it. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)

## Local release check

```sh
bun install --frozen-lockfile
bun run build
bun tools/pack-release.ts /tmp/effect-octokit.tgz
bun tools/check-package.ts /tmp/effect-octokit.tgz
bun tools/check-publication.ts /tmp/effect-octokit.tgz
```
