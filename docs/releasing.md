# Publishing a release

The root package is distributed as an npm tarball. Bun resolves the workspace catalogs first, then npm packs the resulting manifest and distribution files. CI publishes from the unpacked directory to a loopback registry and compares the uploaded bytes with the tarball. The site and research workspaces stay private.

Beepboop prepares the version, pushes the `v<version>` tag and starts the [release workflow](../.github/workflows/release.yml). The workflow builds and tests the packed tarball, publishes it to npm through Beepboop and attaches it to the GitHub Release. Beepboop publishes with the npm credential that it grants to this repository's `release` operation.

## Local release check

```sh
bun install --frozen-lockfile
bun run build
bun tools/pack-release.ts /tmp/effect-octokit.tgz
bun tools/check-package.ts /tmp/effect-octokit.tgz
bun tools/check-publication.ts /tmp/effect-octokit.tgz
```
