# Revalidate REST responses with ETags

When you poll a repository, let GitHub tell you whether the result changed. Set `GITHUB_TOKEN` and reuse one cache across requests.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { makeInMemoryETagCache } from '@kjanat/effect-octokit/etag';
import { Console, Effect } from 'effect';

const etagCache = makeInMemoryETagCache(100);
const poll = Effect.gen(function* () {
  const github = yield* GitHub;
  const read = github.request('GET /repos/{owner}/{repo}', {
    owner: 'Effect-TS',
    repo: 'effect',
  });
  const first = yield* read;
  const next = yield* read;
  yield* Console.log(first.data.stargazers_count, next.data.stargazers_count);
});
await Effect.runPromise(poll.pipe(Effect.provide(GitHub.layerConfig(undefined, { etagCache }))));
```

The first successful GET with an ETag stores the response. A later GET sends that tag in `If-None-Match`. GitHub still receives a request each time. On HTTP 304, the client returns status 200, the saved body and the merged response headers. A fresh header overrides a saved one. The `afterResponse` hook sees the original HTTP status. A failed request still [reports the failure](failures.md).

The cache handles JSON and text, including individual [REST pages](pagination.md). It skips writes, byte streams, ranges and requests with explicit conditional headers. A response with `Cache-Control: no-store`, `Vary: *` or `Set-Cookie` cannot populate the cache.

## Share a store across workers

`makeInMemoryETagCache()` keeps up to 100 entries in the current process or isolate. For persistent storage, import `makeETagCache` from `@kjanat/effect-octokit/etag` and pass an `ETagStore`. Implement these operations as Effects.

| Operation         | Behavior                                                                 |
| ----------------- | ------------------------------------------------------------------------ |
| `get(key)`        | Return the stored string or `undefined` for a miss.                      |
| `set(key, value)` | Save the opaque string with a retention period appropriate for the data. |
| `remove(key)`     | Delete the stored entry.                                                 |

A delayed 304 can return its original body to its caller. Only the latest lookup started for the key may begin a write or eviction, even after a miss or reinsertion of identical bytes. A newer failed lookup can therefore leave the cache cold. Cache instances sharing one store object serialize mutations within a runtime. Once a write or removal starts, it holds the lock until the store operation settles, even if the caller cancels the request.

Across isolates, route the entire cache operation for a key through one owner. The owner must read the current entry, compare it with the original and apply the change under the same lock. Serializing individual `get`, `set` and `remove` calls leaves a gap between the comparison and the update.

Store failures leave the network result intact. Cache keys hash the complete URL and request headers, including credentials, after `beforeRequest`. A token change therefore starts a new entry. Values can contain private repository data, so keep the store private and restrict access by tenant.

An injected Effect HTTP client bypasses the cache because it can add credentials later. With a custom `fetch`, supply credentials through the GitHub client or `beforeRequest`. Use a separate store per identity when the transport adds its own credentials.
