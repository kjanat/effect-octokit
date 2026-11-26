# effect-octokit

[![Animated intro for effect-octokit](site/public/brand/intro.gif)](site/public/brand/intro.mp4)

**Design stage.** This repository maps Octokit’s API and tests how it behaves under Effect. The adapter currently exports no runtime API.

[Make a GitHub request with Octokit and Effect](https://kjanat.github.io/effect-octokit/guide/start/) · [Find an endpoint](docs/upstream/rest/README.md) · [Watch the intro](site/public/brand/intro.mp4)

The [proposed adapter](docs/public-api.md) wraps an existing Octokit client. Octokit handles route expansion, authentication and plugin hooks. The handwritten [Effect modules](src/effect/README.md) define when work starts, how interruption reaches fetch, and how a stream releases its iterator. The [source layout](src/README.md) and [implementation sequence](docs/roadmap/README.md) map that work to files and tests.

## Development

Install the tool versions in [mise.toml](mise.toml), then run from the repository root:

```sh
mise install
mise exec -- bun install --frozen-lockfile
mise exec -- bun install --cwd tools --frozen-lockfile
mise exec -- bun run docs:dev
```

The root package builds ESM and declarations with `bun run build`. Its entry point is empty while the API is at the contract stage. `bun fmt` formats the repository, `bun check` type-checks the TypeScript, `bun run lint` uses Biome, and `bun run research:check` verifies the locked research profile. The [site guide](site/README.md) covers production builds and hosting.
