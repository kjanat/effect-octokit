# Read multiple pages

Use `github.pages` to read response headers and `github.items` to work with individual records. This example asks for five pull requests per page and stops after ten titles.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { Effect, Stream } from 'effect';

const titles = Effect.gen(function* () {
  const github = yield* GitHub;
  return yield* github
    .items('GET /repos/{owner}/{repo}/pulls', {
      owner: 'Effect-TS',
      repo: 'effect',
      state: 'open',
      per_page: 5,
    })
    .pipe(
      Stream.take(10),
      Stream.map((pr) => pr.title),
      Stream.runCollect,
    );
});
console.log(Array.from(await Effect.runPromise(titles.pipe(Effect.provide(GitHub.layer())))));
```

`per_page` sets the page size. `Stream.take(10)` limits the total number of titles across pages. With five results on each page, this program requests two pages even if the second response links to a third. Each run starts a fresh stream.

## Choose the stream element

- `github.items` emits one record at a time. It unwraps arrays, the `items` field in search results and the `commits` field in comparisons. Use `Stream.runForEach` to process a large result without collecting it in memory.
- `github.pages` emits one response at a time. Use it when you need `headers['x-ratelimit-remaining']`, search totals or multiple arrays from one response, such as both `files` and `commits` in a comparison.

## Follow the next page

The client follows the next URL in the `Link` header even when a search page contains no items. It keeps your request headers and rejects repeated links and URLs outside the configured API. For comparisons without a next link, it uses `total_commits` to determine whether another page exists.

For `GET /repos/{owner}/{repo}/commits`, a 409 on the first page produces an empty stream. Later conflicts fail the stream with `GitHubError`.

[Find a REST endpoint](upstream/rest/README.md) · [Handle a failed request](failures.md)
