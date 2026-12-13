# Make a GitHub request

The adapter uses Octokit Core and returns lazy Effects. Install the package and its Effect peer from npm.

```sh
npm install @kjanat/effect-octokit effect
```

Save this as `request.ts` and run `bun request.ts`. It reads a public repository and prints `octokit/octokit.js`. A token is optional for this request.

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

Creating `repository` makes zero HTTP requests. Running it starts the request, and interrupting the fiber aborts the active fetch. Core applies the configured authentication and headers. For named REST methods, retry and throttling, use the [full client](public-api.md).

[Read multiple pages](pagination.md) · [Handle a failed request](failures.md) · [Find a REST endpoint](upstream/rest/README.md) · [See the adapter API](public-api.md)
