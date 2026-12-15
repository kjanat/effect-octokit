# Contributing to effect-octokit

Run `bun install --frozen-lockfile` from the repository root. See the [source layout](src/README.md), [tests](test/README.md), [development tools](tools/README.md) and [documentation site](site/README.md) for task-specific commands.

## Publishing a release

The root package is distributed as an npm tarball. Bun resolves the workspace catalogs first, then npm packs the resulting manifest and distribution files. CI publishes from the unpacked directory to a loopback registry and compares the uploaded bytes with the tarball. The site and research workspaces stay private.

Beepboop [prepares the version](.github/workflows/prepare-release.yml) and [pushes the version tag](.github/workflows/release-main.yml). The [tag workflow](.github/workflows/release.yml) builds, tests and publishes the package. Once that operation succeeds, Beepboop creates a draft and dispatches [GitHub publication](.github/workflows/github-release.yml). With [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/), npm exchanges the GitHub Actions OIDC identity from the `npm` environment for a short-lived publish token.

Configure the GitHub Actions trusted publisher on `@kjanat/effect-octokit` for owner `kjanat`, repository `effect-octokit`, workflow filename `release.yml` and environment `npm`. Under **Allowed actions**, enable direct `npm publish`. Keep `id-token: write` on the publish job and leave `NODE_AUTH_TOKEN` unset.

Complete the first successful publish within two days of creating the trusted publisher. If it expires before validation, delete it and recreate it before retrying.

### Recovery checklist

1. Use a stable, signed annotated version tag. Protect release tags against replacement and deletion.
2. Retry a failed npm publication on the original tag run. A manual observation dispatch cannot publish to npm.
3. If npm succeeded, retry only the GitHub operation in Beepboop. It uses the original source commit and tag to verify the registry tarball with [releaser](https://github.com/kjanat/releaser). A provenance or asset mismatch requires investigation.
4. Check the npm and GitHub publications under their respective operations.

## Local release check

```sh
bun install --frozen-lockfile
bun run build
bun tools/pack-release.ts /tmp/effect-octokit.tgz
bun tools/check-package.ts /tmp/effect-octokit.tgz
bun tools/check-publication.ts /tmp/effect-octokit.tgz
```

### Historical releases

The v0.1.1 package was published from a recovery dispatch. Its statement names the default-branch workflow commit `57434a7`. The [package job](https://github.com/kjanat/effect-octokit/actions/runs/48884117990/job/150333210000) checked out tag commit `d8efe47`. The tag verification policy rejects this dispatch identity. The v0.1.0 bootstrap predates trusted publishing. Only [run 48711403744](https://github.com/kjanat/effect-octokit/actions/runs/48711403744) matches its signed tag. Keep both tags and npm versions intact.
