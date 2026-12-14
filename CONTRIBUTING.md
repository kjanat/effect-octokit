# Contributing to effect-octokit

Run `bun install --frozen-lockfile` from the repository root. See the [source layout](src/README.md), [tests](test/README.md), [development tools](tools/README.md) and [documentation site](site/README.md) for task-specific commands.

## Publishing a release

The root package is distributed as an npm tarball. Bun resolves the workspace catalogs first, then npm packs the resulting manifest and distribution files. CI publishes from the unpacked directory to a loopback registry and compares the uploaded bytes with the tarball. The site and research workspaces stay private.

Beepboop [prepares the version](.github/workflows/prepare-release.yml) and [pushes the version tag](.github/workflows/release-main.yml). The [release workflow](.github/workflows/release.yml) builds and tests the tarball, publishes it to npm and attaches it to the GitHub Release. With [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/), npm exchanges the GitHub Actions OIDC identity from the `npm` environment for a short-lived publish token.

Configure the GitHub Actions trusted publisher on `@kjanat/effect-octokit` for owner `kjanat`, repository `effect-octokit`, workflow filename `release.yml` and environment `npm`. Under **Allowed actions**, enable direct `npm publish`. Keep `id-token: write` on the publish job and leave `NODE_AUTH_TOKEN` unset.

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
