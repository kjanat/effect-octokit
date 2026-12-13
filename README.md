# effect-octokit

[![Animated intro for effect-octokit](site/public/brand/intro.gif)](site/public/brand/intro.mp4)

An Effect adapter for Octokit, with an endpoint reference and compatibility experiments. For the first release, follow the [publication guide](docs/releasing.md).

[Make a GitHub request with Octokit and Effect](https://effect-octokit.kjanat.dev/guide/start/) · [Find an endpoint](docs/upstream/rest/README.md) · [Watch the intro](site/public/brand/intro.mp4)

The [adapter](docs/public-api.md) creates an Octokit Core client with `GitHub.layer()`, `GitHub.layerToken(token)` or `GitHub.layerConfig()`. Use typed routes such as `github.request('GET /user')`. For named REST methods, pagination, retries and throttling, install `octokit` and use `fromOctokit(new Octokit())`. Application code imports from `effect` and `@kjanat/effect-octokit`, including its [App, OAuth and webhook modules](docs/native-workflows.md). Octokit handles route expansion, authentication and plugin hooks. The [Effect modules](src/effect/README.md) define when work starts, how interruption reaches fetch, and how a stream releases its iterator. The [compatibility report](docs/compatibility.md) records the locked baseline and verification boundaries.

Use [batched reads](docs/native-workflows.md#read-several-things-in-one-request) when concurrent consumers need different fields of a repository, issue or pull request. The read service combines their selections and chooses REST or GraphQL for them.

## Development

Install the tool versions in [mise.toml](mise.toml), then run from the repository root:

```sh
mise install
mise exec -- bun install --frozen-lockfile
mise exec -- bun run docs:dev
```

The root package builds ESM and declarations with `bun run build`. `bun fmt` formats the repository, `bun run typecheck` runs tsrs, `bun run lint` runs Biome and type-aware Oxlint with the Effect language-service rules, and `bun run research:check` verifies the locked research profile. CI rejects lint errors, warnings and informational diagnostics. Compile-only fixtures assert Effect and Stream types without running them. The TypeScript configuration lists the individual experimental GraphQL and unstable platform APIs used here. Other exports still trigger stability diagnostics. The [site guide](site/README.md) covers production builds and hosting.
