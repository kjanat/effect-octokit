# Research tools

These tools read the installed Octokit packages and regenerate the API reference. The inputs are the npm tarballs recorded in [the root lockfile](../bun.lock). The outputs are Markdown in [the upstream inventory](../docs/upstream/README.md).

From the repository root, use Bun 1.4.5 and Git:

```sh
bun install --frozen-lockfile
bun run --cwd tools check
```

| Command (run in this directory) | Result                                                                                                                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bun inventory.ts`              | Writes a machine-readable JSON inventory to stdout. Compares every named REST and enterprise method key against the installed client or plugin.                                                              |
| `bun run update`                | Regenerates the REST, route-difference, Enterprise and webhook catalogues, export mapping, profile exports table and Enterprise types. Removes obsolete generated namespace pages.                           |
| `bun run probe`                 | Runs the offline transport experiments for fiber interruption and REST paginator signal propagation.                                                                                                         |
| `bun run check`                 | Reports catalogue drift without writing, checks local Markdown file links and runs the probes. It also type-checks and runs all three guide examples against local HTTP responses. Exits nonzero on failure. |

To inspect open PRs in an upstream SDK repository, run `bun upstream-pulls.ts octokit/rest.js 20` in this directory. The command uses GitHub’s API and accepts an optional `GITHUB_TOKEN`. The inventory and catalogue commands run offline.

**Updating upstream.** Edit the exact versions in `catalogs.research` in the [root package.json](../package.json). From the repository root, run `bun install`, `bun run research:update`, then `bun run research:check`. The generator formats its Markdown with `bun fmt` before writing or comparing it. Review the lockfile and catalogue diff together. Review handwritten distribution descriptions, source observations and capability contracts against the new releases. If the paginator starts forwarding the signal itself, the characterization test fails deliberately so the recorded observation gets reviewed.

[Indexer](inventory.ts) · [Catalogue renderer](catalogues.ts) · [Transport probes](probe.test.ts) · [Link checker](check-links.ts)

The indexer reads package manifests through Effect’s `FileSystem` and decodes them with `Schema`. The [CLI runtime](runtime.ts) supplies Bun’s services. Formatters, Git, the example compiler and FFmpeg run as scoped child processes. A nonzero exit fails the command. Temporary example and media directories are scoped to each run.

### Browser bundle checks

After `bun run build`, run `bun tools/measure-bundles.ts` from the repository root to compare minified and gzipped browser bundles with Effect bundled and external. The root entry re-exports every named export. The client entry calls `GET /user` through the default layer.

`bun tools/check-package.ts` builds two browser imports from the packed package with Effect external. The root budget of 40,000 minified bytes allows about 5,000 bytes above the Core baseline. The 1,000-byte budget for `safeDiagnostic` allows bundler overhead around a small projection. Both builds reject the full SDK, Octokit plugins, App, OAuth App, REST, Webhooks and Bottleneck in their output.

### Tooling boundaries

Resolve the public package export map and declarations from the exact consuming package. Record npm version and artifact identity for each profile; follow nested dependencies rather than assuming a hoisted type package is universal. Read shipped named endpoint tables, decorators, eligible pagination routes, enterprise profiles and webhook names. Supplement those with a curated inventory of overloaded callables, synchronous fields, subscriptions, constructors and middleware. Review type/runtime discrepancies manually.

Generate stable, sorted signatures and catalogue rows. Preserve aliases, body remapping, alternate base URLs, empty argument lists and callable helper surfaces. Emit forwarding to real methods only; generated code never contains retry logic, URL expansion, auth, response parsing or Effect runtime policy. Feed the manifest to the [parity checks](../test/README.md). Fail on an unclassified export or a difference requiring human review.

A published package's internal table is acceptable as a version-pinned research input. Prefer a supported export when available. Record the upstream license and provenance before redistributing generated SDK material.

### Renovate

The [Renovate configuration](../renovate.json) reads npm versions from both root catalog fields. Renovate 44.263.5 skips Bun's catalog references during native extraction. Run `renovate --platform=local --dry-run=extract` with `LOG_LEVEL=debug` to see the versions under the JSONata manager.

On same-repository Renovate PRs, the [catalog workflow](../.github/workflows/renovate-catalogs.yml) installs the updated dependencies, regenerates the tables and commits any resulting lockfile or documentation changes to the PR branch. CI runs against the resulting commit. Renovate ignores that workflow’s commit author when deciding whether someone has edited its branch.

### Consumer bundles and REST code generation

`bun run build && bun tools/measure-bundles.ts` prints byte counts for minified browser ESM consumer entries, with Effect bundled and external. The final experiment rebuilds one diagnostic export from disposable copies of the manifest and distribution to measure the effect of a package-side-effect declaration. The repository manifest stays intact.

To reproduce the GitHub REST experiment, download the bundled OpenAPI document and pass its path to the probe. It runs both full-client generator modes, generates one endpoint with its reachable components, and feeds GitHub's published success examples to that client using an in-memory HTTP transport.

```sh
curl -fL https://raw.githubusercontent.com/github/rest-api-description/24ad2324873619c2865a0b7e4533b63ef3484832/descriptions/api.github.com/api.github.com.json -o /tmp/github-openapi.json
bun tools/probe-openapi.ts /tmp/github-openapi.json
```

The probe runs `openapigen` in an isolated tool installation matching the installed Effect version. Pass an existing generator executable as a second argument for offline runs. The generated client and the input spec stay outside the published package.
