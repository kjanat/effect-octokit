import assert from 'node:assert/strict';
import { GitHub, traceRequest, waitForPullRequestChecks } from '@kjanat/effect-octokit';
import { makeApp } from '@kjanat/effect-octokit/app';
import {
	authenticateDevice,
	createCallbackAuth,
	createStrategy,
	createTokenAuth,
} from '@kjanat/effect-octokit/auth';
import { makeOAuthLambdaHandler } from '@kjanat/effect-octokit/middleware/lambda';
import {
	makeAppNodeHandler,
	makeOAuthNodeHandler,
	makeWebhooksNodeHandler,
} from '@kjanat/effect-octokit/middleware/node';
import { makeOAuthWebHandler, makeWebhooksWebHandler } from '@kjanat/effect-octokit/middleware/web';
import { makeOAuthApp } from '@kjanat/effect-octokit/oauth';
import { makeEnterprise, updateTextFile } from '@kjanat/effect-octokit/plugins';
import { GitHubReads } from '@kjanat/effect-octokit/reads';
import type { Endpoints, OpenapiTypes } from '@kjanat/effect-octokit/types';
import { makeWebhooks } from '@kjanat/effect-octokit/webhooks';
import { Config, Context, Effect, Redacted } from 'effect';

const repository = { owner: 'a', repo: 'b' };
let hookCalls = 0;
let requests = 0;
let shaReads = 0;
let runReads = 0;
const fetch = async (url: string, init: RequestInit) => {
	requests++;
	const path = new URL(url).pathname;
	const json = (value: unknown) => Object.defineProperty(Response.json(value), 'url', { value: url });
	assert.equal(new Headers(init.headers).get('authorization'), 'token token');
	if (path.endsWith('/pulls/42')) {
		shaReads++;
		return json({ number: 42, head: { sha: shaReads === 1 ? 'old' : 'new' } });
	}
	if (path.endsWith('/check-runs')) {
		runReads++;
		return json({
			total_count: 1,
			check_runs: [{ name: 'lint', status: 'completed', conclusion: 'success' }],
		});
	}
	if (path.endsWith('/statuses'))
		return json([
			{ context: 'ci', state: 'success' },
			{ context: 'ci', state: 'pending' },
		]);
	throw Error(`Unexpected route ${url}`);
};
const check = Effect.gen(function* () {
	const client = yield* GitHub;
	yield* client.hook.wrap('request', (next, options) =>
		Effect.gen(function* () {
			hookCalls++;
			return yield* next(options);
		}),
	);
	return yield* waitForPullRequestChecks({
		...repository,
		pull_number: 42,
		interval: 1,
		timeout: '10 seconds',
	});
}).pipe(
	Effect.scoped,
	Effect.provide(
		GitHub.layerConfig(Config.succeed(Redacted.make('token')), {
			request: { fetch },
			throttle: { enabled: false },
		}),
	),
);
assert.equal(requests, 0);
const summary = await Effect.runPromise(check);
assert.equal(summary.successful, true);
assert.equal(summary.sha, 'new');
assert.equal(summary.statuses.length, 1);
assert.equal(hookCalls, requests);
assert.equal(runReads, 2);

await Effect.runPromise(
	Effect.gen(function* () {
		const app = yield* makeApp({ appId: 123, privateKey: Redacted.make('test-key') });
		const install = yield* app.getInstallationOctokit(1);
		assert.equal(typeof install.rest.repos.get, 'function');
		const oauth = yield* makeOAuthApp({ clientId: 'client', clientSecret: Redacted.make('secret') });
		let oauthEvents = 0;
		yield* Effect.gen(function* () {
			yield* oauth.onScoped('token.created', (event) =>
				Effect.sync(() => {
					assert.equal(typeof event.octokit.rest.issues.get, 'function');
					oauthEvents++;
				}),
			);
			yield* oauth.getUserOctokit({ token: 'scoped', scopes: [] });
		}).pipe(Effect.scoped);
		const user = yield* oauth.getUserOctokit({ token: 'test', scopes: [] });
		assert.equal(typeof user.rest.pulls.get, 'function');
		assert.equal(oauthEvents, 1);
		const login = yield* makeOAuthWebHandler(oauth, { pathPrefix: '/auth' });
		assert.equal((yield* login(new Request('https://example.test/auth/login')))?.status, 302);
		const enterpriseOauth = yield* makeOAuthApp({
			clientType: 'github-app',
			clientId: 'id',
			clientSecret: 'secret',
		});
		yield* makeOAuthWebHandler(enterpriseOauth);
		yield* makeOAuthLambdaHandler(enterpriseOauth);
		yield* makeOAuthNodeHandler(enterpriseOauth);
		yield* makeOAuthNodeHandler(oauth);
		yield* makeOAuthLambdaHandler(oauth);
		const nodeApp = yield* makeApp({
			appId: 1,
			privateKey: 'unused',
			oauth: { clientId: 'id', clientSecret: 'secret' },
			webhooks: { secret: 'secret' },
		});
		yield* makeAppNodeHandler(nodeApp);
		const location = yield* oauth.getWebFlowAuthorizationUrlEffect({ state: 'example' });
		assert.equal(new URL(location.url).searchParams.get('state'), 'example');
		const token = yield* createStrategy(createTokenAuth, 'abc');
		assert.equal((yield* token()).token, 'abc');

		const hooks = yield* makeWebhooks({ secret: Redacted.make('secret') });
		yield* makeWebhooksNodeHandler(hooks);
		yield* makeWebhooksWebHandler(hooks);
		let deliveries = 0;
		const payload = '{}';
		const signature = yield* hooks.sign(payload);
		const deliver = hooks.verifyAndReceive({ id: '1', name: 'ping', payload, signature });
		yield* Effect.gen(function* () {
			yield* hooks.on('ping', () =>
				Effect.sync(() => {
					deliveries++;
				}),
			);
			yield* deliver;
		}).pipe(Effect.scoped);
		yield* deliver;
		assert.equal(deliveries, 1);

		const enterprise = yield* makeEnterprise('enterpriseServer316');
		assert.ok(Object.keys(enterprise).length > 0);
		const challenge = {
			device_code: 'd',
			user_code: 'u',
			verification_uri: 'https://example.test',
			interval: 1,
			expires_in: 300,
		};
		let verified = false;
		const auth = yield* authenticateDevice(
			{
				clientId: 'id',
				fetch: async (input) => {
					if ((input instanceof Request ? input.url : new URL(input).href).endsWith('/device/code'))
						return Response.json(challenge);
					assert.equal(verified, true);
					return Response.json({ access_token: 'device-token', scope: 'repo', token_type: 'bearer' });
				},
			},
			(value) =>
				Effect.sync(() => {
					assert.equal(value.user_code, 'u');
					verified = true;
				}),
		);
		assert.equal(auth.token, 'device-token');
		assert.equal(
			yield* authenticateDevice({ clientId: 'id', fetch: async () => Response.json(challenge) }, () =>
				Effect.fail('stop' as const),
			).pipe(Effect.flip),
			'stop',
		);
	}),
);

type Issue = OpenapiTypes.components['schemas']['issue'];
type IssueResponse = Endpoints['GET /repos/{owner}/{repo}/issues/{issue_number}']['response']['data'];
const issueNumber: (issue: IssueResponse) => number = (issue: Issue): number => issue.number;
assert.equal(typeof issueNumber, 'function');

const file = await Effect.runPromise(
	updateTextFile({
		...repository,
		path: 'notes.md',
		message: 'Update notes',
		content: (current) => Effect.succeed(current.content),
	}).pipe(
		Effect.provide(
			GitHub.layer({
				throttle: { enabled: false },
				request: { fetch: async () => Response.json({ sha: '1', content: 'aGk=', type: 'file' }) },
			}),
		),
	),
);
assert.equal(file.updated, false);

class TokenSource extends Context.Service<TokenSource, { read: Effect.Effect<Redacted.Redacted<string>> }>()(
	'consumer/TokenSource',
) {}
const callbackAuth = createCallbackAuth({
	callback: () => Effect.flatMap(TokenSource, (source) => source.read),
});
const authConsumer = Effect.gen(function* () {
	const client = yield* GitHub;
	const user = yield* traceRequest(client, 'rest', (request) =>
		client.rest.users.getAuthenticated({ request }),
	);
	assert.equal(user.data.login, 'consumer');
});
await Effect.runPromise(
	authConsumer.pipe(
		Effect.provide(
			callbackAuth.layer({
				throttle: { enabled: false },
				request: {
					fetch: async (_url: string, init: RequestInit) => {
						assert.equal(new Headers(init.headers).get('authorization'), 'token consumer-token');
						return Response.json({ login: 'consumer' });
					},
				},
			}),
		),
		Effect.provideService(TokenSource, { read: Effect.succeed(Redacted.make('consumer-token')) }),
	),
);
const simpleAuth = createCallbackAuth({ callback: () => Effect.succeed('token') });
assert.equal((await Effect.runPromise(simpleAuth.authentication)).type, 'token');

const selected = await Effect.runPromise(
	Effect.flatMap(GitHubReads, (read) => read.repository(repository, ['name'])).pipe(
		Effect.provide(
			GitHubReads.layerToken('abc', {
				throttle: { enabled: false },
				request: { fetch: async () => Response.json({ data: { r0: { name: 'packed' } } }) },
			}),
		),
	),
);
assert.equal(selected.name.toUpperCase(), 'PACKED');
// @ts-expect-error Only selected fields are available.
assert.equal(selected.description, undefined);
