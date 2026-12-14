# Publishing a release

The root package is distributed as an npm tarball. Bun resolves the workspace catalogs first, then npm packs the resulting manifest and distribution files. CI publishes from the unpacked directory to a loopback registry and compares the uploaded bytes with the tarball. The site and research workspaces stay private.

Beepboop prepares the version, pushes the `v<version>` tag and starts the [release workflow](../.github/workflows/release.yml). The workflow builds and tests the packed tarball, publishes it to npm through Beepboop and attaches it to the GitHub Release. The publish job uses [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/): npm exchanges the GitHub Actions OIDC identity from the `npm` environment for a short-lived publish token. Beepboop does not supply an npm credential.

Configure the trusted publisher on `@kjanat/effect-octokit` for GitHub Actions: owner `kjanat`, repository `effect-octokit`, workflow filename `release.yml`, environment `npm`. Under **Allowed actions**, enable direct `npm publish`; staged publishing alone is not enough for this workflow. Keep `id-token: write` on the publish job and do not supply `NODE_AUTH_TOKEN`.

Complete the first successful publish within two days of creating the trusted publisher. If it expires before validation, delete it and recreate it before retrying.

On a tag push, Beepboop’s `publish-tagged-release` action creates the GitHub Release as the Beepboop App and attaches the same tarball published to npm. GitHub reruns use the workflow from the original tag. When Beepboop dispatches recovery on the default branch, the workflow uses an App token for that execution and publishes the original tag.

## Local release check

```sh
bun install --frozen-lockfile
bun run build
bun tools/pack-release.ts /tmp/effect-octokit.tgz
bun tools/check-package.ts /tmp/effect-octokit.tgz
bun tools/check-publication.ts /tmp/effect-octokit.tgz
```
