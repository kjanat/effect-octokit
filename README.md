# effect-octokit

[![NPM Version](https://img.shields.io/npm/v/@kjanat/effect-octokit?logo=npm&labelColor=CB3837&color=black)](https://npm.im/@kjanat/effect-octokit)

Use GitHub’s REST and GraphQL APIs from Effect. `@kjanat/effect-octokit` turns Octokit requests into lazy Effects with typed responses and errors. When you interrupt a request, the adapter cancels the active fetch.

[Documentation](https://effect-octokit.kjanat.dev/)

[![Watch the effect-octokit intro](site/public/brand/intro.gif)](site/public/brand/intro.mp4)

## Make your first request

Install the adapter and Effect together.

```sh
npm install @kjanat/effect-octokit effect
```

Save this example as `request.ts` and run `bun request.ts`. It prints `octokit/octokit.js` without a token.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { Effect } from 'effect';

const repository = Effect.gen(function* () {
	const github = yield* GitHub;
	return yield* github.request('GET /repos/{owner}/{repo}', {
		owner: 'octokit',
		repo: 'octokit.js',
	});
});
const { data } = await Effect.runPromise(repository.pipe(Effect.provide(GitHub.layer())));
console.log(data.full_name);
```

The route tells TypeScript which parameters the request accepts and which fields you can read from `data`. The request starts when you run the Effect.

## Authenticate

Replace `GitHub.layer()` with `GitHub.layerConfig()` to read `GITHUB_TOKEN` from the environment. If your application already has a token, pass it to `GitHub.layerToken(token)`.

## Choose a client

**Octokit Core** powers the built-in `GitHub` service. Use it for typed REST routes, GraphQL queries and mutations, authentication and request hooks.

**Full Octokit** adds named methods such as `github.rest.repos.get`, pagination, retries and throttling. Run `npm install octokit` and wrap the client with `fromOctokit`. If you already have a configured Octokit instance, pass it directly.

```ts
import { fromOctokit } from '@kjanat/effect-octokit';
import { Octokit } from 'octokit';

const github = fromOctokit(new Octokit());
const repository = github.rest.repos.get({ owner: 'octokit', repo: 'octokit.js' });
```

## Guides

- [Find a REST endpoint](https://effect-octokit.kjanat.dev/guide/upstream/rest/)
- [Read multiple pages with a Stream](https://effect-octokit.kjanat.dev/guide/pagination/)
- [Handle a failed request](https://effect-octokit.kjanat.dev/guide/failures/)
- [Batch reads, check pull requests and work with GitHub Apps](https://effect-octokit.kjanat.dev/guide/native-workflows/)
- [Browse the API and migration guide](https://effect-octokit.kjanat.dev/guide/public-api/)
