# Work with GitHub from Effect

Install `@kjanat/effect-octokit` and `effect`. Use `GitHub.layer()` for anonymous reads, `GitHub.layerToken(Redacted.make(token))` for a supplied credential, or `GitHub.layerConfig()` to read `GITHUB_TOKEN` through Effect Config.

## Read several things in one request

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

`networkCount` requires REST. Other reads of that same repository share its GET. Anonymous clients share public REST reads. Clients with a dynamic token provider run individual REST reads because two calls can represent different users. Use a separate layer for each credential. The client retains its configured GitHub Enterprise URL, hooks and HTTP retry settings.

A layer defaults to ten distinct objects per GraphQL request and two simultaneous HTTP operations. Set `GitHubReads.layer({ maxBatchSize, concurrency })` to adjust these limits. A missing object fails with `ReadNotFound`. A field error reaches callers that selected that field. Unattributed GraphQL errors and HTTP failures reach every caller sharing the request. Interrupting the final waiting fiber cancels its in-flight fetch. The planner never replays a failed query as REST. Fewer HTTP requests can still consume multiple [GitHub GraphQL rate-limit points](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api).

### Bring a typed GraphQL query

Use `read.query(Operation, variables)` for data beyond those three projections, including organizations, projects and nested connections. It accepts Effect query operations with self-contained variable and result schemas. Define the operation once in a module. With a fixed token, concurrent uses of a compatible template share a POST, and equal variable sets share a result. Templates emitted by `@effect/graphql-generator` work directly. Plain documents and templates that Effect cannot alias execute individually. Pagination still requires requesting the next cursor. To write, call `graphql(mutationDocument, resultSchema, variables)` from `@kjanat/effect-octokit/graphql`. Each execution sends its own operation. The read planner checks the selected operation before sending it.

```ts
import { GitHubReads } from '@kjanat/effect-octokit/reads';
import { Effect, Schema } from 'effect';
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
```

## Wait for a pull request's checks

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { waitForPullRequestChecks } from '@kjanat/effect-octokit/checks';
import { Effect } from 'effect';

const summary = await Effect.runPromise(
  waitForPullRequestChecks({ owner: 'Effect-TS', repo: 'effect', pull_number: 42 }).pipe(
    Effect.provide(GitHub.layerConfig()),
  ),
);
console.log(summary.sha, summary.successful);
```

The operation follows the PR head, paginates check runs and commit statuses, keeps the newest status per context and confirms the SHA before returning. Failed checks produce a completed summary with `successful: false`. Empty or pending results keep polling. The defaults are a ten-second interval and a fifteen-minute timeout. A timeout fails with `PullRequestChecksTimedOut`. Its `lastObservation` holds the last head SHA, checks and statuses, and empty arrays mean GitHub reported no checks for that head. Interruption stops polling and aborts active requests. The report covers checks visible to the token when GitHub responds. Branch-protection rules and jobs registered later can affect mergeability.

## Validate a REST operation

Use `operation` for runtime checks at both ends of a request. It decodes parameters before sending the request and decodes the response body before returning. A decoding failure produces a `SchemaError`.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { operation } from '@kjanat/effect-octokit/rest';
import { Effect } from 'effect';

const getRepo = operation('repos/get');
const { data } = await Effect.runPromise(
  getRepo.execute({ owner: 'Effect-TS', repo: 'effect' }).pipe(Effect.provide(GitHub.layer())),
);
console.log(data.full_name);
```

Each [operation](upstream/rest/README.md) exposes its `route`, `parameters` schema and `response` schema. Use the latter to decode a saved response offline.

## Query GraphQL

Describe the fields your query returns with Effect Schema. A GraphQL failure includes the server’s `errors` and any `partialData`. Use `graphqlPages` with a `pageInfo` selector to follow one connection across multiple requests.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { graphql } from '@kjanat/effect-octokit/graphql';
import { Effect, Schema } from 'effect';

const viewer = graphql(
  'query { viewer { login } }',
  Schema.Struct({ viewer: Schema.Struct({ login: Schema.String }) }),
);
console.log(await Effect.runPromise(viewer.pipe(Effect.provide(GitHub.layerConfig()))));
```

## Read repositories as a GitHub App

Supply your App ID, private key and the numeric installation ID you want to query. This example reads at most five repositories visible to that installation.

```ts
import { makeApp } from '@kjanat/effect-octokit/app';
import { Config, Effect, Stream } from 'effect';

const repositories = Effect.gen(function* () {
  const app = yield* makeApp({
    appId: yield* Config.String('GITHUB_APP_ID'),
    privateKey: yield* Config.Redacted('GITHUB_PRIVATE_KEY'),
  });
  const id = yield* Config.Number('GITHUB_INSTALLATION_ID');
  return yield* app.repositories(id).pipe(
    Stream.take(5),
    Stream.map(({ repository }) => repository.full_name),
    Stream.runCollect,
  );
});
console.log(Array.from(await Effect.runPromise(repositories)));
```

Use `app.installation(id)` for a client or `app.installationLayer(id)` to run a program that requires `GitHub`. You can also stream `app.installations` and work with the client that accompanies each installation.

## Sign in a user

For a browser login, redirect the user to the returned URL. Keep `state` and `verifier` in that user’s server-side session. When GitHub redirects back, compare the state with the session value before exchanging the code.

```ts
import { makeOAuthApp } from '@kjanat/effect-octokit/oauth';
import { Config, Effect } from 'effect';

const login = Effect.gen(function* () {
  const app = yield* makeOAuthApp({
    clientId: yield* Config.String('GITHUB_CLIENT_ID'),
    clientSecret: yield* Config.Redacted('GITHUB_CLIENT_SECRET'),
  });
  return yield* app.authorizationUrl({ redirectUri: 'https://example.com/oauth/callback' });
});
```

Use `app.exchangeCode({ code, redirectUri, verifier })` to get a grant and `app.userClient(grant.token)` to call GitHub as that user. The `makeOAuthWebHandler` helper handles redirects and callbacks. For a terminal application, use `authenticateDevice` to display the verification URL and user code.

## Receive a signed webhook

Pass the original request body to the handler so it can verify GitHub’s signature. Register listeners in the same scope as the server. Closing that scope removes the listeners.

```ts
import { webhooksHandler } from '@kjanat/effect-octokit/middleware/web';
import { webhookSchema } from '@kjanat/effect-octokit/rest';
import { makeWebhooks } from '@kjanat/effect-octokit/webhooks';
import { Config, Console, Effect } from 'effect';

const setup = Effect.gen(function* () {
  const hooks = yield* makeWebhooks({
    secret: yield* Config.Redacted('GITHUB_WEBHOOK_SECRET'),
    schema: webhookSchema,
  });
  yield* hooks.on('issues.opened', (event) => Console.log(event.payload.issue.title));
  return webhooksHandler(hooks);
});
```

The handler accepts a `Request` and returns an Effect. If it returns `undefined`, pass the request to your next route. The default webhook path is `/api/github/webhooks`. Use `nodeHandler` or `lambdaHandler` to connect the same handler to a Node server or Lambda function.
