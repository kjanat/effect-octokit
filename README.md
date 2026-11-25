# effect-octokit

An Effect-native adapter for Octokit with typed GitHub requests, cancellation, and streaming pagination.

This repository is a design and upstream API inventory. The examples describe the intended interface. The package has no implementation or installation instructions yet.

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
| [Architecture](src/README.md) | Where should a contributor put a change? |
| [Octokit bindings](src/octokit/README.md) | Which semantics belong to the SDK? |
| [Effect behavior](src/effect/README.md) | Who owns laziness, interruption, scopes, errors, and callback lifetimes? |
| [Implementation sequence](docs/roadmap/README.md) | Which dependency or hard case should be addressed first? |
| [Acceptance criteria](test/README.md) | What would establish parity with a real Octokit client? |

One publishable library. The two source trees have different owners and share a release because changing a binding can change the caller's interruption or failure contract. The inventory is versioned research, not a runtime dependency.
