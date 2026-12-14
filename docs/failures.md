# Handle a failed request

A 404 response can mean a repository is missing or private. This program returns `null` in either case and propagates other failures.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { Effect } from 'effect';

const lookup = Effect.gen(function* () {
  const github = yield* GitHub;
  return yield* github
    .request('GET /repos/{owner}/{repo}', {
      owner: 'Effect-TS',
      repo: 'effect',
    })
    .pipe(
      Effect.map(({ data }) => data.full_name),
      Effect.catch((error) => (error.status === 404 ? Effect.succeed(null) : Effect.fail(error))),
    );
});
console.log(await Effect.runPromise(lookup.pipe(Effect.provide(GitHub.layer()))));
```

The `status` field identifies an HTTP failure. A transport failure can occur before a response arrives. Before retrying a write, consider whether the original request might have succeeded even though the response was lost.

[Make a request](start.md) · [Read multiple pages](pagination.md)
