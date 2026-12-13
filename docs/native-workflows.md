# Work with GitHub from Effect

Install `@kjanat/effect-octokit` and `effect`. The adapter installs and configures the SDK. Use `GitHub.layer()` for anonymous reads, `GitHub.layerToken(Redacted.make(token))` for a supplied credential, or `GitHub.layerConfig()` to read `GITHUB_TOKEN` through Effect Config.

## Read several things in one request

Ask for the fields each consumer needs. Provide the same `GitHubReads` layer to the whole program so independent consumers can share requests. For example, a page header and an issue card can load concurrently:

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

`networkCount` requires REST. Other reads of that same repository share its GET. Anonymous clients share public REST reads. Clients supplied through `fromOctokit` and clients with callback credentials run individual REST reads because two calls can represent different users. Use a separate layer for each credential. The client retains its configured GitHub Enterprise URL, hooks and HTTP retry settings.

A layer defaults to ten distinct objects per GraphQL request and two simultaneous HTTP operations. Set `GitHubReads.layer({ maxBatchSize, concurrency })` to adjust these limits. A missing object fails with `ReadNotFound`. A field error reaches callers that selected that field. Unattributed GraphQL errors and HTTP failures reach every caller sharing the request. Interrupting the final waiting fiber cancels its in-flight fetch. The planner never replays a failed query as REST. Fewer HTTP requests can still consume multiple [GitHub GraphQL rate-limit points](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api).

### Bring a typed GraphQL query

Use `read.query(Operation, variables)` for data beyond those three projections, including organizations, projects and nested connections. It accepts Effect query operations with self-contained variable and result schemas. Define the operation once in a module. With a fixed token, concurrent uses of a compatible template share a POST, and equal variable sets share a result. Templates emitted by `@effect/graphql-generator` work directly. Plain documents and templates that Effect cannot alias execute individually. Pagination still requires requesting the next cursor. To write, yield the `GitHub` service and call `github.graphql(mutationDocument, variables)`. Each execution sends its own operation. The read planner checks the selected operation before sending it.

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
	waitForPullRequestChecks({ owner: 'octokit', repo: 'octokit.js', pull_number: 42 }).pipe(
		Effect.provide(GitHub.layerConfig()),
	),
);
console.log(summary.sha, summary.successful);
```

The operation follows the PR head, paginates check runs and commit statuses, keeps the newest status per context and confirms the SHA before returning. Failed checks produce a completed summary with `successful: false`. Empty or pending results keep polling. The defaults are a ten-second interval and a fifteen-minute timeout. A timeout fails with `PullRequestChecksTimedOut`. Its `lastObservation` holds the last head SHA, checks and statuses, and empty arrays mean GitHub reported no checks for that head. Interruption stops polling and aborts active requests. The report covers checks visible to the token when GitHub responds. Branch-protection rules and jobs registered later can affect mergeability.

## Installation and OAuth clients

```ts
import { makeApp } from '@kjanat/effect-octokit/app';
import { makeOAuthApp } from '@kjanat/effect-octokit/oauth';
import { Config, Effect } from 'effect';

const repositories = Effect.gen(function* () {
	const app = yield* makeApp({
		appId: yield* Config.String('GITHUB_APP_ID'),
		privateKey: yield* Config.Redacted('GITHUB_PRIVATE_KEY'),
	});
	const installation = yield* app.getInstallationOctokit(42);
	return yield* installation.rest.apps.listReposAccessibleToInstallation({});
});

const login = Effect.gen(function* () {
	const app = yield* makeOAuthApp({
		clientId: yield* Config.String('GITHUB_CLIENT_ID'),
		clientSecret: yield* Config.Redacted('GITHUB_CLIENT_SECRET'),
	});
	return yield* app.getWebFlowAuthorizationUrlEffect({ state: crypto.randomUUID() });
});
```

Persist and verify OAuth state in your application. `getUserOctokit` returns an Effect client. `oauth.onScoped` and `app.onWebhook` give handlers a wrapped `event.octokit` and release their subscriptions when the scope closes. Configure `webhooks.secret` on the App before registering an App webhook. For a standalone dispatcher, acquire `makeWebhooks({ secret })` from `/webhooks`, register with `yield* hooks.on(...)` in a scope and pass the original body and signature to `verifyAndReceive`.

## Device login and authentication strategies

```ts
import { authenticateDevice } from '@kjanat/effect-octokit/auth';
import { Console } from 'effect';

const login = authenticateDevice({ clientId: 'your-client-id', scopes: ['read:user'] }, (challenge) =>
	Console.log(`Open ${challenge.verification_uri} and enter ${challenge.user_code}`),
);
```

The verification callback can require services and fail in its own error channel. The device grant returns the credential after GitHub approves it. `/auth` also provides token, callback, unauthenticated, app, OAuth app and OAuth user strategies. `/actions` provides `makeActionsClient()` and `actionAuth` for a GitHub Actions job.

## Fetch a credential for each request and trace its HTTP attempts

```ts
import { GitHub, traceRequest } from '@kjanat/effect-octokit';
import { createCallbackAuth } from '@kjanat/effect-octokit/auth';
import { Config, Effect } from 'effect';

const auth = createCallbackAuth({
	callback: () =>
		Effect.gen(function* () {
			return yield* Config.Redacted('GITHUB_TOKEN');
		}),
});
const getUser = Effect.gen(function* () {
	const github = yield* GitHub;
	return yield* traceRequest(github, 'request', (request) => github.request('GET /user', { request }));
});
const user = await Effect.runPromise(getUser.pipe(Effect.provide(auth.layer())));
console.log(user.data.login);
```

The callback can read an Effect service, return a redacted token, or return `undefined` for an anonymous request. Supply the callback's services to `auth.layer()`. Each request reads the current credential. Interrupting a request also interrupts its pending credential lookup. To inspect the authentication result directly, use `yield* auth.authentication` in an Effect program. This retains the callback's typed failures. On a client request, a credential failure travels through the client's usual `OctokitError` channel with the original cause.

## Hooks, plugins and types

Inside `Effect.scoped`, register a request wrapper with `yield* client.hook.wrap('request', (next, options) => next(options).pipe(Effect.withSpan('github.request')))`. Keep the request in the same scope. `wrapRaw` accepts the SDK's Promise-based continuation for existing hooks.

Use `makeEnterprise('enterpriseServer316', { baseUrl })` from `/plugins` for a typed Enterprise profile. Every SDK package in the [inventory](upstream/export-mapping.md) has a type namespace under `@kjanat/effect-octokit/types`. Common types such as `Endpoints`, `RequestParameters` and `EmitterWebhookEvent` are named type exports there.

For a file update, `updateTextFile({owner, repo, path, message, content})` from `/plugins` uses the current `GitHub` service. Supply text to write, `null` to delete, or an Effect callback that computes the replacement from the current contents. Equal contents skip the write.

## Serve OAuth requests

```ts
import { makeOAuthWebHandler } from '@kjanat/effect-octokit/middleware/web';
import { makeOAuthApp } from '@kjanat/effect-octokit/oauth';
import { Config, Effect } from 'effect';

const setup = Effect.gen(function* () {
	const app = yield* makeOAuthApp({
		clientId: yield* Config.String('GITHUB_CLIENT_ID'),
		clientSecret: yield* Config.Redacted('GITHUB_CLIENT_SECRET'),
	});
	return yield* makeOAuthWebHandler(app, { pathPrefix: '/auth' });
});
```

Run setup once. Each call to the resulting handler takes a Web Request and returns an Effect with a Response or `undefined` for an unmatched route. The Node entry point exposes `makeAppNodeHandler`, `makeOAuthNodeHandler` and `makeWebhooksNodeHandler`. Use `makeOAuthLambdaHandler` for API Gateway v2 events and `makeWebhooksWebHandler` for Web webhook requests.

By default, `createToken` lets the SDK select the OAuth strategy’s transport. Interrupting the Effect stops waiting for the result. To propagate interruption into HTTP requests, pass an explicit `request` (for example, `app.octokit.request`). After the exchange returns to the authenticator, Octokit controls publication of `token.created`. A listener can receive that event after interruption.
