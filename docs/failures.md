# Handle a failed request

A 404 response can mean a repository is missing or private. This program returns `null` in either case and propagates other failures.

```ts
import { GitHub, safeDiagnostic } from '@kjanat/effect-octokit';
import { Console, Effect } from 'effect';

const lookup = Effect.gen(function* () {
  const github = yield* GitHub;
  return yield* github
    .request('GET /repos/{owner}/{repo}', {
      owner: 'Effect-TS',
      repo: 'effect',
    })
    .pipe(
      Effect.map(({ data }) => data.full_name),
      Effect.catchIf(
        (error) => error.status === 404,
        () => Effect.succeed(null),
      ),
      Effect.tapError((error) => Console.error(safeDiagnostic(error))),
    );
});
console.log(await Effect.runPromise(lookup.pipe(Effect.provide(GitHub.layer()))));
```

## Diagnose the failure

`safeDiagnostic(error)` returns only `_tag`, `status` and `requestId`. The ID comes from GitHub’s `x-github-request-id` response header. A transport failure can leave both the status and the ID undefined. Keep the full error inside your program because `data`, `headers` and `cause` can contain private information.

## Limit retries

The default client makes one attempt. Use `GitHub.layer({ retries: 2 })` for up to three attempts per eligible GET or HEAD request, including each page of a REST stream. The client retries transport failures, server errors, 429 responses and 403 responses that indicate throttling. It uses a numeric `retry-after` delay or the rate limit reset time when available, then falls back to exponential backoff.

Writes, GraphQL POST requests and `bodyStream` downloads bypass automatic retries. If a write loses its response, check the remote state before repeating it. To space out request starts across one client, set `minRequestInterval`, for example `GitHub.layer({ minRequestInterval: '1 second' })`.

[Make a request](start.md) · [Read multiple pages](pagination.md)
