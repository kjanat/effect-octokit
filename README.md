# effect-octokit

[![NPM Version](https://img.shields.io/npm/v/@kjanat/effect-octokit?logo=npm&labelColor=CB3837&color=black)](https://npm.im/@kjanat/effect-octokit)

Call GitHub from Effect with one `GitHub` service. A REST route tells TypeScript which parameters you can pass and what GitHub returns. The same service can stream pages, run GraphQL queries and wait for a pull request’s checks.

[Documentation](https://effect-octokit.kjanat.dev/)

[![Watch the effect-octokit intro](site/public/brand/intro.gif)](site/public/brand/intro.mp4)

## Make your first request

Install the client with Effect 4.1.5 or later in the 4.x series. The client uses Effect HTTP directly.

```sh
npm install @kjanat/effect-octokit effect@^4.1.5
```

Save this example as `request.ts` and run `bun request.ts`. It prints `Effect-TS/effect` without a token.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { Effect } from 'effect';

const repository = Effect.gen(function* () {
  const github = yield* GitHub;
  return yield* github.request('GET /repos/{owner}/{repo}', {
    owner: 'Effect-TS',
    repo: 'effect',
  });
});
const { data } = await Effect.runPromise(repository.pipe(Effect.provide(GitHub.layer())));
console.log(data.full_name);
```

Running the Effect starts the request. Interrupting its fiber cancels the active fetch. If you also need runtime validation, use [`operation('repos/get')`](https://effect-octokit.kjanat.dev/guide/upstream/rest/#validate-a-rest-operation). Import `operation` from `@kjanat/effect-octokit/rest/repos` to load only the schemas needed for repository operations.

## Authenticate

Replace `GitHub.layer()` with `GitHub.layerConfig()` to read `GITHUB_TOKEN` from the environment. If your application already has a token, pass it to `GitHub.layerToken(token)`. Provide the layer once around your program to share credentials and request pacing across calls.

Use `/app` to [sign GitHub App JWTs](https://effect-octokit.kjanat.dev/guide/apps/) and `/actions` to [request or verify Actions OIDC tokens](https://effect-octokit.kjanat.dev/guide/oidc/). The client installs `micro509` automatically.

## Stream pull requests

Use the same service to read multiple pages. This program stops after the first ten open pull requests.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { Effect, Stream } from 'effect';

const titles = Effect.gen(function* () {
  const github = yield* GitHub;
  return yield* github
    .items('GET /repos/{owner}/{repo}/pulls', {
      owner: 'Effect-TS',
      repo: 'effect',
      state: 'open',
      per_page: 5,
    })
    .pipe(
      Stream.take(10),
      Stream.map((pr) => pr.title),
      Stream.runCollect,
    );
});
console.log(Array.from(await Effect.runPromise(titles.pipe(Effect.provide(GitHub.layer())))));
```

## Git reads

The `/refs` entry point uses [git-remote-refs](https://github.com/kjanat/git-remote-refs)
for Git data. Supply a plain fetch function. For private repositories, set
`auth` to an installation token with repository contents read access.
Octokit sends it only to the repository's Git endpoints and refuses redirects.
The raw content CDN helper is anonymous.

```ts
import { Effect } from 'effect';
import { defaultBranch, branchExists } from '@kjanat/effect-octokit/refs';

const repository = { owner: 'kjanat', repo: 'effect-octokit', fetch };
const branch = await Effect.runPromise(defaultBranch(repository));
const exists = await Effect.runPromise(branchExists(repository, 'release/next'));
```

`defaultBranch` reads the symbolic HEAD, including an unborn branch.
It returns `undefined` when the server omits the target. A failed discovery
fails the effect, so a connection error cannot look like an absent branch.

Use `listRefs` for several prefixes in one discovery, `getRef` for an
exact name, `resolve` for short names, and `getObject` or `peel`
for objects. Each Git response is limited to 4 MiB. The best-effort helpers
`refCommit` and `publicFileAtCommit` return an empty option when the
commit is ambiguous or the read fails. File reads use the raw content CDN.

## Guides

- [Find a REST endpoint](https://effect-octokit.kjanat.dev/guide/upstream/rest/)
- [Handle a failed request](https://effect-octokit.kjanat.dev/guide/failures/)
- [Choose a client and configure the transport](https://effect-octokit.kjanat.dev/guide/public-api/)
- [Batch related reads](https://effect-octokit.kjanat.dev/guide/reads/)
- [Update a text file](https://effect-octokit.kjanat.dev/guide/files/)
- [Run in GitHub Actions](https://effect-octokit.kjanat.dev/guide/authentication/#run-in-github-actions)
- [Verify a GitHub Actions OIDC token](https://effect-octokit.kjanat.dev/guide/oidc/)
- [Poll with ETags](https://effect-octokit.kjanat.dev/guide/conditional-requests/)
- [Use Cloudflare Workers and Workflows](https://effect-octokit.kjanat.dev/guide/workers/)
- [Receive a signed webhook](https://effect-octokit.kjanat.dev/guide/webhooks/)
