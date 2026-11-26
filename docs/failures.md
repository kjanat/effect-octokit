# Handle a failed request

Adapter failures have a `_tag` and retain the upstream failure in `originalCause`. This example returns an empty result when GitHub answers 404. A private repository can also return 404 when the supplied credentials cannot see it.

```ts
import { fromOctokit } from '@kjanat/effect-octokit';
import { Effect } from 'effect';
import { Octokit } from 'octokit';

const github = fromOctokit(new Octokit({ auth: process.env.GITHUB_TOKEN }));
const lookup = github.rest.repos
	.get({
		owner: 'octokit',
		repo: 'octokit.js',
	})
	.pipe(
		Effect.map(({ data }) => data.full_name),
		Effect.catch((error) =>
			error._tag === 'HttpError' && error.status === 404 ? Effect.succeed(null) : Effect.fail(error),
		),
	);

console.log(await Effect.runPromise(lookup));
```

The umbrella client includes retry and throttling plugins. An additional Effect retry can repeat a whole SDK attempt sequence. For a write operation, decide whether it is safe to repeat after a lost response. `safeDiagnostic` projects a tag and optional status without including the original cause.

[Make a request](start.md) · [Inspect the SDK behavior](upstream/observations.md)
