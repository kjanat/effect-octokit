# Read multiple pages

Install the full client with `npm install octokit`. For clients with REST pagination, the adapter exposes `pages` for complete responses and `items` for individual records. This example reads the first ten open pull requests and stops fetching when it has enough.

```ts
import { fromOctokit } from '@kjanat/effect-octokit';
import { Octokit } from 'octokit';
import { Effect, Stream } from 'effect';

const titles = Effect.gen(function* () {
	const github = fromOctokit(new Octokit());
	return yield* github
		.items('GET /repos/{owner}/{repo}/pulls', {
			owner: 'octokit',
			repo: 'octokit.js',
			state: 'open',
			per_page: 5,
		})
		.pipe(
			Stream.take(10),
			Stream.map((pr) => pr.title),
			Stream.runCollect,
		);
});
console.log(Array.from(await Effect.runPromise(titles)));
```

Each stream run creates a fresh iterator. The adapter supplies a signal through the defaulted request method, so interruption can reach active page fetches. Octokit follows GitHub’s next-page link even when a page contains zero records.

For a literal route, `items` infers the record type from the adapter’s installed `@octokit/plugin-paginate-rest` declarations. A route absent from that table yields `unknown` unless you supply an item type. If your client exposes a typed REST method for the route, pass the method to `items` to infer the record type from that client.

[See the experiment](upstream/observations.md) · [Look up paginated routes](upstream/rest/README.md)
