# effect-octokit

[![Animated intro for effect-octokit](site/public/brand/intro.gif)](site/public/brand/intro.mp4)

[Documentation](https://effect-octokit-docs.apt-hake-0569.chatgpt.site) · [Watch the MP4](site/public/brand/intro.mp4) · [Public API contract](docs/public-api.md)

An Effect-native adapter for Octokit with typed GitHub requests, cancellation, and streaming pagination.

**Adapter status:** Design and API contracts. The executable [research tools](tools/README.md) reproduce the catalogue and probes. The library itself has no implementation.

```ts
const title = Effect.gen(function* () {
  const github = yield* GitHub
  const { data } = yield* github.rest.pulls.get({
    owner: "kjanat", repo: "effect-octokit", pull_number: 1,
  })
  return data.title
})
// The application supplies its existing, authenticated Octokit instance.
const program = title.pipe(Effect.provide(GitHub.layer(installationOctokit)))
```

| Start here | Question it answers |
| --- | --- |
| [Public API and examples](docs/public-api.md) | What does each Octokit operation become for an Effect caller? |
| [Upstream surface](docs/upstream/README.md) | Which API does each Octokit distribution actually expose? |
| [Named methods and raw routes](docs/upstream/rest/README.md) | Which endpoints exist, which have decorators, and which support pagination? |
| [Architecture](src/README.md) | Which directory owns a change? |
| [Octokit bindings](src/octokit/README.md) | Which semantics belong to the SDK? |
| [Effect behavior](src/effect/README.md) | Who owns laziness, interruption, scopes, errors, and callback lifetimes? |
| [Implementation sequence](docs/roadmap/README.md) | Which components depend on each other? |
| [Acceptance criteria](test/README.md) | How is parity with Octokit measured? |

Both source trees belong to one package. A change to an Octokit binding can affect how a caller observes interruption or failure, so the bindings and Effect behavior share a release. The upstream inventory lives in the development docs.

## Development

Install the tool versions in [mise.toml](mise.toml), then run from the repository root:

```sh
mise install
mise exec -- bun install --frozen-lockfile
mise exec -- bun install --cwd tools --frozen-lockfile
mise exec -- bun run docs:dev
```

The root package builds ESM and declarations with `bun run build`. Its entry point is empty while the API is at the contract stage. `bun run fmt` uses @kjanat/fmt, `bun run lint` uses Biome, and `bun run research:check` verifies the locked research profile. The [site guide](site/README.md) covers production builds and hosting.
