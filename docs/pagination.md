# Read multiple pages

The adapter exposes `pages` for complete responses and `items` for individual records. This example reads the first ten open pull requests and stops fetching when it has enough.

```ts
import { Effect, Stream } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit } from '@kjanat/effect-octokit';

const github = fromOctokit(new Octokit({ auth: process.env.GITHUB_TOKEN }));
const titles = github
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
console.log(Array.from(await Effect.runPromise(titles)));
```

Each stream run creates a fresh iterator. The adapter supplies a signal through the defaulted request method, so interruption can reach active page fetches. Octokit follows GitHub’s next-page link even when a page contains zero records.

[See the experiment](upstream/observations.md) · [Look up paginated routes](upstream/rest/README.md)
