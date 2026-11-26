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

npm requires an existing package before a maintainer can configure its trusted publisher. For the first release the workflow attaches the verified tarball to GitHub. Download it to a new directory and publish that file using the npm account that owns the scope. For version 0.1.0:

```sh
gh release download v0.1.0 --repo kjanat/effect-octokit --pattern effect-octokit-0.1.0.tgz
tar -xzf effect-octokit-0.1.0.tgz
cd package
npm publish --workspaces=false --ignore-scripts --access public
```

In the package settings on npm, add the GitHub Actions trusted publisher for owner `kjanat`, repository `effect-octokit`, workflow `release.yml`, and allow direct publication. Subsequent approved tags publish the verified tarball with OIDC and provenance. A retry checks the integrity of any version already on npm and compares any existing release asset before reusing it. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)

## Local release check

```sh
bun install --frozen-lockfile
bun run build
bash tools/pack-release.sh /tmp/effect-octokit.tgz
bun tools/check-package.ts /tmp/effect-octokit.tgz
bun tools/check-publication.ts /tmp/effect-octokit.tgz
```
