# Make a GitHub request

The adapter creates the GitHub client and returns lazy Effects. Effect is its only peer dependency. Once the [first version is published](releasing.md), install the package from npm:

```sh
npm install @kjanat/effect-octokit effect
```

Save this as `request.ts` and run `bun request.ts`. It reads a public repository and prints `octokit/octokit.js`. A token is optional for this request.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { Effect } from 'effect';

const repository = Effect.gen(function* () {
	const github = yield* GitHub;
	return yield* github.rest.repos.get({
		owner: 'octokit',
		repo: 'octokit.js',
	});
});
const { data } = await Effect.runPromise(repository.pipe(Effect.provide(GitHub.layer())));
console.log(data.full_name);
```

Creating `repository` makes zero HTTP requests. Running it starts the request, and interrupting the fiber aborts the active fetch. Octokit still applies the authentication, headers and retry settings of that client.

[Read multiple pages](pagination.md) · [Handle a failed request](failures.md) · [Find a REST endpoint](upstream/rest/README.md) · [See the adapter API](public-api.md)
