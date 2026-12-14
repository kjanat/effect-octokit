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

Each run starts a fresh stream. GitHub supplies the next page URL in the response’s `Link` header. `Stream.take` stops the stream as soon as the requested number of records arrives. To process records as they come in, use `Stream.runForEach` instead of collecting the stream.

[Find a REST endpoint](upstream/rest/README.md) · [Handle a failed request](failures.md)
