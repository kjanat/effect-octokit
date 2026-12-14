# Make a GitHub request

Install the client and its Effect 4 peer dependency. The example uses Bun to run TypeScript directly.

```sh
npm install @kjanat/effect-octokit effect@^4.1.5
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

## Read the response

`yield* GitHub` gets the client from the layer. The route requires `owner` and `repo` and determines the type of `data`. Change `data.full_name` to `data.default_branch` to print the repository’s default branch. Destructure `{ data, status, headers, url }` to keep the HTTP metadata too.

Creating `repository` only describes the work. Each run starts a new request. Interrupting the fiber aborts the active fetch.

## Read a private repository

Set `GITHUB_TOKEN` in the environment and replace `GitHub.layer()` with `GitHub.layerConfig()`. The layer reads the token when your program acquires the client. A missing token fails configuration before the request starts. If your application already has a credential, pass a string or a redacted value to `GitHub.layerToken(token)`.

When you combine several requests, provide the layer around the combined Effect so they share a client. Use `Effect.runPromise` at the boundary where your application expects a promise.

[Read multiple pages](pagination.md) · [Handle a failed request](failures.md) · [Find a REST endpoint](upstream/rest/README.md) · [See the SDK API](public-api.md)
