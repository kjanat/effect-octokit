# Make a GitHub request

The adapter wraps an Octokit client and returns lazy Effects. It uses Octokit and Effect as peers. Once the [first version is published](releasing.md), install the package from npm:

```sh
npm install @kjanat/effect-octokit effect octokit
```

Save this as `request.ts` and run `bun request.ts`. It reads a public repository and prints `octokit/octokit.js`. A token is optional for this request.

```ts
import { fromOctokit } from '@kjanat/effect-octokit';
import { Effect } from 'effect';
import { Octokit } from 'octokit';

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
const github = fromOctokit(octokit);
const repository = github.rest.repos.get({
	owner: 'octokit',
	repo: 'octokit.js',
});

const { data } = await Effect.runPromise(repository);
console.log(data.full_name);
```

Creating `repository` makes zero HTTP requests. Running it starts the request, and interrupting the fiber aborts the active fetch. Octokit still applies the authentication, headers and retry settings of that client.

[Read multiple pages](pagination.md) · [Handle a failed request](failures.md) · [Find a REST endpoint](upstream/rest/README.md) · [See the adapter API](public-api.md)
