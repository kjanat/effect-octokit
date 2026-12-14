# Batch related reads

Set `GITHUB_TOKEN` to a token that can read the repository. Both examples use the [configured client](authentication.md).

Ask for the fields each consumer needs. Provide the same `GitHubReads` layer to the whole program so independent consumers can share requests. For example, a page header and an issue card can load concurrently.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { GitHubReads } from '@kjanat/effect-octokit/reads';
import { Effect, Layer } from 'effect';

const repo = { owner: 'Effect-TS', repo: 'effect' };
const header = Effect.flatMap(GitHubReads, (read) => read.repository(repo, ['name', 'stargazerCount']));
const card = Effect.flatMap(GitHubReads, (read) => read.issue({ ...repo, number: 42 }, ['title', 'url']));

const page = Effect.all({ header, card }, { concurrency: 'unbounded' });
const data = await Effect.runPromise(
  page.pipe(Effect.provide(GitHubReads.layer().pipe(Layer.provide(GitHub.layerConfig())))),
);
console.log(data.header.stargazerCount, data.card.title);
```

With a fixed token these two reads produce one GraphQL POST. The planner merges field selections for the same object, shares repository roots between nested objects, and returns exactly the fields each caller selected. A sequential read that depends on a previous result starts a new request. Results are never cached across batches.

| Read          | Selectable fields                                                                         |
| ------------- | ----------------------------------------------------------------------------------------- |
| `repository`  | `name`, `description`, `url`, `isPrivate`, `isArchived`, `stargazerCount`, `networkCount` |
| `issue`       | `number`, `title`, `body`, `url`, `createdAt`, `updatedAt`, `closed`                      |
| `pullRequest` | All issue fields plus `isDraft`, `merged`, `headRefName`, `baseRefName`                   |

`networkCount` requires REST. Other reads of that same repository can share its GET. Anonymous clients share public REST reads. Setting `token`, `headers`, `httpClient` or `beforeRequest` makes the credential mode dynamic. In that case the three projections above use separate REST requests because each call can represent a different user. Use a separate layer for each credential.

## Set limits and handle failures

A layer defaults to ten distinct objects per GraphQL request and two simultaneous HTTP operations. Set `GitHubReads.layer({ maxBatchSize, concurrency })` to adjust these limits. Choose 1 to 50 objects per batch and 1 to 16 concurrent requests.

A missing object fails with `ReadNotFound`. A field error reaches callers that selected that field. Unattributed GraphQL errors and HTTP failures reach every caller sharing the request. Interrupting the final waiting fiber cancels its in-flight fetch. The planner never replays a failed query as REST. Fewer HTTP requests can still consume multiple [GitHub GraphQL rate-limit points](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api).

## Bring a typed GraphQL query

Install the optional GraphQL parser to use `read.query`. Without it, this method fails with `InvalidRead` before sending a request. The repository, issue and pull request reads above and the [GraphQL client](graphql.md) work without the parser.

```sh
npm install graphql@^17
```

Use `read.query(Operation, variables)` for data beyond those three projections, including organizations, projects and nested connections. It accepts Effect query operations with self-contained variable and result schemas. Define the operation once in a module.

With a fixed token, concurrent uses of a compatible template share a POST, and equal variable sets share a result. Templates emitted by `@effect/graphql-generator` work directly. Plain documents and templates that Effect cannot alias execute individually. Pagination still requires requesting the next cursor.

For [mutations](graphql.md), call `graphql(mutationDocument, resultSchema, variables)` from `@kjanat/effect-octokit/graphql`. Each execution sends its own operation. The read planner checks the selected operation before sending it.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { GitHubReads } from '@kjanat/effect-octokit/reads';
import { Effect, Layer, Schema } from 'effect';
import { GraphQL } from 'effect/graphql';

const UserLogin = GraphQL.query('UserLogin', {
  document: {
    variables: [{ name: 'login', body: 'String!' }],
    selections: [{ name: 'user', body: ['(login:$', 'login', '){login}'] }],
    fragments: [],
  },
  variables: { login: Schema.String },
  result: Schema.Struct({ user: Schema.NullOr(Schema.Struct({ login: Schema.String })) }),
});
const users = Effect.flatMap(GitHubReads, (read) =>
  Effect.forEach(['kjanat', 'octocat', 'kjanat'], (login) => read.query(UserLogin, { login }), {
    concurrency: 'unbounded',
  }),
);
const layer = GitHubReads.layer().pipe(Layer.provide(GitHub.layerConfig()));
const results = await Effect.runPromise(users.pipe(Effect.provide(layer)));
console.log(results.map(({ user }) => user?.login));
```

The two lookups for `kjanat` share a result. The output preserves all three positions in the input.
