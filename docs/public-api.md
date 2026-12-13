# Adapter API

Use `GitHub.layer()`, `GitHub.layerToken(token)` or `GitHub.layerConfig()` to provide the built-in client. [Apps, authentication and PR checks](native-workflows.md) shows the Effect entry points. `fromOctokit` accepts an existing client. Use `GitHub`, `layerFromOctokit`, `layerFromConstructor`, or `layerFor` to provide a client through Effect services. `GitHubClient<C>` retains the supplied client's capabilities, and `GitHubError` describes adapter failures. Start with [Make a GitHub request](start.md).

## Migrating from 0.1.1

`GitHub` and `makeGitHub` now use Octokit Core. Call `github.request('GET /user')` in place of `github.rest.users.getAuthenticated()`. Core includes GraphQL, authentication and hooks. It leaves retries and throttling to the application.

For named REST methods, pagination, retries and throttling, install `octokit` with `npm install octokit` and wrap its client directly. You can pass the previous plugin options to its constructor.

```ts
import { fromOctokit } from '@kjanat/effect-octokit';
import { Octokit } from 'octokit';

const github = fromOctokit(new Octokit());
const repository = github.rest.repos.get({ owner: 'octokit', repo: 'octokit.js' });
```

For a service with plugin types, use `layerFor` with a custom key for `GitHubClient<Octokit>`. The built-in `GitHub` service exposes Core methods even when you supply a full client through `layerFromOctokit` or `layerFromConstructor`.

Import PR check helpers and types from `@kjanat/effect-octokit/checks` and `bindEnterprise` from `@kjanat/effect-octokit/plugins`.

## Entry points

| Import                                                      | Main helpers                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `@kjanat/effect-octokit`                                    | `GitHub`, `makeGitHub`, `fromOctokit`, `safeDiagnostic`                                      |
| `@kjanat/effect-octokit/checks`                             | `waitForPullRequestChecks`, `PullRequestChecksTimedOut`                                      |
| `@kjanat/effect-octokit/reads`                              | `GitHubReads` for field selections, automatic REST/GraphQL routing and typed GraphQL queries |
| `@kjanat/effect-octokit/auth`                               | `authenticateDevice`, `makeAppAuth`, `makeOAuthAppAuth`, `createStrategy`, `bindStrategy`    |
| `@kjanat/effect-octokit/actions`                            | `makeActionsClient`, `actionAuth`, `makeActionAuth`                                          |
| `@kjanat/effect-octokit/types`                              | Named endpoint types and per-package type namespaces                                         |
| `@kjanat/effect-octokit/standalone`                         | `request`, `graphql`, `withCustomRequest`, `endpoint`, `GraphqlResponseError`                |
| `@kjanat/effect-octokit/app`                                | `makeApp`, `fromApp`                                                                         |
| `@kjanat/effect-octokit/oauth`                              | `makeOAuthApp`, `fromOAuthApp`                                                               |
| `@kjanat/effect-octokit/webhooks`                           | `makeWebhooks`, `fromWebhooks`, `fromEventHandler`, signing and verification helpers         |
| `@kjanat/effect-octokit/plugins`                            | `makeEnterprise`, `updateTextFile`, `extend`, `bindEnterprise`                               |
| `@kjanat/effect-octokit/middleware/node`, `/web`, `/lambda` | Host-specific middleware and invocation helpers                                              |

The snippets below illustrate composition; supply the imports and application values in your own program.

The plugins entry point also exports `composePaginateRest(client, routeOrMethod, parameters?, mapper?)` and `composePaginateRest.iterator(...)`. These use the standalone REST pagination plugin with an existing raw Octokit Core client. Collection returns an Effect; the iterator returns a fresh, pull-driven Stream for each run. The mapper is synchronous and may call `done()` to stop after the current page.

For standalone SDK functions, import `request`, `graphql`, or `withCustomRequest` from `@kjanat/effect-octokit/standalone`. They return Effects while retaining the corresponding upstream request or GraphQL call forms; `endpoint` remains a synchronous upstream helper.

For an installed Enterprise plugin, `bindEnterprise(rawClient, 'enterpriseServer316')` binds the named profile with its generated method keys. Profile validation checks method names and route metadata in each namespace. Route types use matching upstream declarations where available; unmatched routes return `unknown`. `makeEnterprise(profile, options)` creates a client with the matching plugin.

Use `traceRequest(github, 'request', (request) => github.request('GET /repos/{owner}/{repo}', { owner, repo, request }))` to opt a request into tracing. It records an operation span and per-fetch attempt spans without URLs, headers, bodies or error messages. The provided request options must reach the SDK operation for its attempts to be observed. See [request tracing](../src/effect/tracing/README.md) for the other families and custom fetch behavior.

Calls keep their Octokit member paths. A request returns a lazy `Effect`, each page iterator returns a `Stream`, and endpoint preparation runs synchronously. The table describes the intended execution rules for each family; consult the [compatibility report](compatibility.md) for the verified baseline.

| SDK member or shape                                                               | Public result                                                    | Rule                                                                                                                  |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `client.rest.pulls.get(args)`, `client.request(...)`                              | `Effect<Response, GitHubError>`                                  | Preserve the complete upstream response, including metadata.                                                          |
| `client.graphql<T>(...)`                                                          | `Effect<T, GitHubError>`                                         | Preserve the operation result type and partial-data failure.                                                          |
| `client.paginate(...)`, `client.graphql.paginate<T>(...)`                         | Effect containing the upstream collected array or merged query   | Collection is an explicit choice.                                                                                     |
| `client.paginate.iterator(...)`, `client.pages(...)`                              | Stream of normalized REST responses                              | Fresh iterator on each run. `client.items(...)` emits each record in order.                                           |
| `client.graphql.paginate.iterator<T>(...)`                                        | Stream of query-shaped pages                                     | A query may contain more than one array. The consumer selects the connection.                                         |
| `client.request.endpoint.parse(...)`, endpoint metadata and constructor defaults  | Synchronous preparation or derived facade                        | Keep synchronous helpers directly usable. Derived callables use their own actual capabilities.                        |
| `client.auth(...)`, `app.getInstallationOctokit(id)`, `oauth.getUserOctokit(...)` | Effect of the specific auth result or child facade               | Child clients retain the original user's or installation's authority.                                                 |
| `app.eachInstallation.iterator()`, `app.eachRepository.iterator(...)`             | Stream of paired client and installation/repository              | Supply callback forms for callers who need traversal completion.                                                      |
| `webhooks.verifyAndReceive(event)`, `webhooks.receive(trustedEvent)`              | Effect of completed dispatch                                     | Handler completion, verification failure and aggregate failures remain observable.                                    |
| `webhooks.on(name, handler)`, hook registrations                                  | Scoped registration where the upstream contract supports release | Bridge the handler's Effect environment and preserve the SDK callback contract.                                       |
| `client.use((raw, signal) => ...)`                                                | Effect of the callback's result                                  | Pass the concrete plugin-extended client. Cancellation of its work depends on what the callback does with the signal. |

### Stream open pull requests

```ts
const openPulls = Effect.gen(function* () {
	const github = fromOctokit(new Octokit());
	return yield* github
		.items('GET /repos/{owner}/{repo}/pulls', {
			owner: 'kjanat',
			repo: 'effect-octokit',
			state: 'open',
		})
		.pipe(
			Stream.take(10),
			Stream.map((pr) => pr.number),
			Stream.runCollect,
		);
});
```

### Plugin-specific work

```ts
const github = fromOctokit(myPluginClient);
const result = github.use((raw, signal) => raw.myPlugin.lookup({ id, request: { signal } }));
```

The callback operates on the actual supplied instance. For a plugin that returns an async iterable or unregister function, supply a typed Stream or scoped adapter with the matching lifetime. For a synchronous getter that reads the clock, creates a nonce or mutates state, offer deferred execution explicitly. Raw log methods stay callable at the SDK boundary; diagnostics emitted by the adapter belong in an Effect and use the application's redaction policy.

[Source layout](../src/README.md) · [Compatibility tests](../test/README.md)
