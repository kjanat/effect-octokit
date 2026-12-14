# Contributing to effect-octokit

Run `bun install --frozen-lockfile` from the repository root. See the [source layout](src/README.md), [tests](test/README.md), [development tools](tools/README.md) and [documentation site](site/README.md) for task-specific commands.

## Publishing a release

The root package is distributed as an npm tarball. Bun resolves the workspace catalogs first, then npm packs the resulting manifest and distribution files. CI publishes from the unpacked directory to a loopback registry and compares the uploaded bytes with the tarball. The site and research workspaces stay private.

Beepboop [prepares the version](.github/workflows/prepare-release.yml) and [pushes the version tag](.github/workflows/release-main.yml). The [release workflow](.github/workflows/release.yml) builds and tests the tarball, publishes it to npm and attaches it to the GitHub Release. With [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/), npm exchanges the GitHub Actions OIDC identity from the `npm` environment for a short-lived publish token.

Configure the GitHub Actions trusted publisher on `@kjanat/effect-octokit` for owner `kjanat`, repository `effect-octokit`, workflow filename `release.yml` and environment `npm`. Under **Allowed actions**, enable direct `npm publish`. Keep `id-token: write` on the publish job and leave `NODE_AUTH_TOKEN` unset.

Complete the first successful publish within two days of creating the trusted publisher. If it expires before validation, delete it and recreate it before retrying.

### Recovery checklist

1. Use a stable, signed and verified annotated `vMAJOR.MINOR.PATCH` tag. The workflow compares the tag’s commit with the Beepboop source checkout and the package version with the execution version. Protect release tags against replacement and deletion in repository rulesets.
2. Rerunning failed jobs uses the original workflow and its retained artifact. To use newer recovery logic, dispatch the observe-release workflow through Beepboop on the default branch with the original execution ID and tag. Never move a tag to pick up a workflow fix.
3. For legacy `v0.1.0` and `v0.1.1`, both versions exist on npm. Check the release and its asset before dispatching. Recover the exact registry bytes by SHA-512. An existing version skips npm publication. A missing release starts as a draft. The workflow resumes an existing draft, verifies the downloaded asset byte for byte and publishes only after verification. A mismatched asset requires manual investigation. Never overwrite it automatically.
4. Check npm provenance, the GitHub release event and both destinations in the Beepboop execution. An existing published release receives missing assets without a second publication event. Reconcile the observation separately if necessary.

All three jobs use job-wide OIDC for Beepboop. Only the publish job runs in the npm environment. Review changes to mutable action tags against the previously reviewed commits before promotion, including nested actions. Verify the trusted publisher configuration in npm and retire any bootstrap token and grant there and in Beepboop. A successful release alone cannot establish that old credentials were revoked.

## Local release check

```sh
bun install --frozen-lockfile
bun run build
bun tools/pack-release.ts /tmp/effect-octokit.tgz
bun tools/check-package.ts /tmp/effect-octokit.tgz
bun tools/check-publication.ts /tmp/effect-octokit.tgz
```

### Verify a recovered release

Run `bash tools/check-release-observation.sh 0.8.0 49351413258` or `bash tools/check-release-observation.sh 0.1.1 48884117990` with signed-in GitHub and Beepboop CLIs. This checks both published destinations on that run and the absence of a repository bootstrap grant. Check issuer-side token retirement in npm separately.

The release job verifies the Sigstore certificate, workflow, tag ref, source commit and SHA-512 before obtaining a write token. Only tag runs can publish a missing npm version. For a missing version, retry the original tag job. A recovery dispatch can repair GitHub assets from an already published, tag-attested npm version.

The legacy v0.1.1 package was published from a recovery dispatch. Its statement names the default-branch workflow commit `57434a7`. The [package job](https://github.com/kjanat/effect-octokit/actions/runs/48884117990/job/150333210000) checked out tag commit `d8efe47`. Its GitHub asset already matches the original artifact and npm. The automated tag check rejects this historical dispatch identity. Do not republish or move the tag. The v0.1.0 package carries tag provenance for `b855f4a`. Of the three executions for that version, only [run 48711403744](https://github.com/kjanat/effect-octokit/actions/runs/48711403744) matches the signed tag. Select that execution for `beepboop executions recover <id> --action redispatch` once the recovery workflow is on master. It will reuse the existing npm package and supply the missing GitHub release. The other attempts used different commits.

Tag pushes request the Beepboop `publish-tagged-release` purpose. Recovery uses its dispatch execution ID. Both use a GitHub App token so publication can deliver downstream events. The npm step has no credential mapping. Registry metadata must identify GitHub Trusted Publishing for all releases after the v0.1.0 bootstrap.
