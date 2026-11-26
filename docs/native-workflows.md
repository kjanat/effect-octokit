# Work with GitHub from Effect

Install `@kjanat/effect-octokit` and `effect`. The adapter installs and configures the SDK. Use `GitHub.layer()` for anonymous reads, `GitHub.layerToken(Redacted.make(token))` for a supplied credential, or `GitHub.layerConfig()` to read `GITHUB_TOKEN` through Effect Config.

## Wait for a pull request's checks

```ts
import { GitHub, waitForPullRequestChecks } from '@kjanat/effect-octokit';
import { Effect } from 'effect';

const summary = await Effect.runPromise(
	waitForPullRequestChecks({ owner: 'octokit', repo: 'octokit.js', pull_number: 42 }).pipe(
		Effect.provide(GitHub.layerConfig()),
	),
);
console.log(summary.sha, summary.successful);
```

The operation follows the PR head, paginates check runs and commit statuses, keeps the newest status per context and confirms the SHA before returning. Failed checks produce a completed summary with `successful: false`. Empty or pending results keep polling. The defaults are a ten-second interval and a fifteen-minute timeout. Interruption stops polling and aborts active requests. The report covers checks visible to the token when GitHub responds. Branch-protection rules and jobs registered later can affect mergeability.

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

The verification callback can require services and fail in its own error channel. The device grant returns the credential after GitHub approves it. `/auth` also provides token, callback, unauthenticated, app, OAuth app and OAuth user strategies. `/actions` provides `makeActionsClient()` and `makeActionAuth()` for a GitHub Actions job.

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
	return yield* traceRequest(github, 'rest', (request) => github.rest.users.getAuthenticated({ request }));
});
const user = await Effect.runPromise(getUser.pipe(Effect.provide(auth.layer())));
console.log(user.data.login);
```

The callback can read an Effect service, return a redacted token, or return `undefined` for an anonymous request. Supply the callback's services to `auth.layer()`. Each request reads the current credential. Interrupting a request also interrupts its pending credential lookup. To inspect the authentication result directly, use `yield* auth.authenticate()` in an Effect program. This retains the callback's typed failures. On a client request, a credential failure travels through the client's usual `OctokitError` channel with the original cause.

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
