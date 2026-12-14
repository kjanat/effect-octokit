# Make a GitHub request

Install the GitHub client and Effect together.

```sh
npm install @kjanat/effect-octokit effect
```

Save this as `request.ts` and run `bun request.ts`. It reads a public repository and prints `Effect-TS/effect`. A token is optional for this request.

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

Creating `repository` makes zero HTTP requests. Running it starts the request, and interrupting the fiber aborts the active fetch. For authenticated requests, provide `GitHub.layerConfig()` to read `GITHUB_TOKEN` from the environment, or supply a credential with `GitHub.layerToken(token)`.

[Read multiple pages](pagination.md) · [Handle a failed request](failures.md) · [Find a REST endpoint](upstream/rest/README.md) · [See the SDK API](public-api.md)
