# effect-octokit

[![NPM Version](https://img.shields.io/npm/v/@kjanat/effect-octokit?logo=npm&labelColor=CB3837&color=black)](https://npm.im/@kjanat/effect-octokit)

Use GitHub’s REST and GraphQL APIs from Effect. The SDK infers response types from the route, streams paginated results and cancels in-flight requests when you interrupt a fiber.

[Documentation](https://effect-octokit.kjanat.dev/)

[![Watch the effect-octokit intro](site/public/brand/intro.gif)](site/public/brand/intro.mp4)

## Make your first request

Install the client and Effect together.

```sh
npm install @kjanat/effect-octokit effect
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

The route tells TypeScript which parameters the request accepts and which fields you can read from `data`. The request starts when you run the Effect.

## Authenticate

Replace `GitHub.layer()` with `GitHub.layerConfig()` to read `GITHUB_TOKEN` from the environment. If your application already has a token, pass it to `GitHub.layerToken(token)`.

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

## Guides

- [Find a REST endpoint](https://effect-octokit.kjanat.dev/guide/upstream/rest/)
- [Handle a failed request](https://effect-octokit.kjanat.dev/guide/failures/)
- [Batch reads, check pull requests and work with GitHub Apps](https://effect-octokit.kjanat.dev/guide/native-workflows/)
- [Migrate from 0.2 or 0.1](https://effect-octokit.kjanat.dev/guide/public-api/#migrate-from-02-or-01)
