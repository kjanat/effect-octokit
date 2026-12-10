import { describe, expect, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { App as StandaloneApp } from '@octokit/app';
import { OAuthApp as StandaloneOAuthApp } from '@octokit/oauth-app';
import { request as standaloneRequest } from '@octokit/request';
import { Context, Effect, Fiber, Stream } from 'effect';
import { App, OAuthApp, Octokit } from 'octokit';
import type { InstallationRow } from '../../src/octokit/apps/index.ts';
import { fromApp } from '../../src/octokit/apps/index.ts';
import { fromOAuthApp } from '../../src/octokit/oauth/index.ts';
import { createDeviceCode } from '../../src/octokit/oauth/standalone.ts';

type Installation = InstallationRow<InstanceType<typeof Octokit>>['installation'];

const installationFixture = (id: number): Installation => ({
	id,
	account: null,
	repository_selection: 'all',
	access_tokens_url: `https://api.github.com/app/installations/${id}/access_tokens`,
	repositories_url: 'https://api.github.com/installation/repositories',
	html_url: `https://github.com/settings/installations/${id}`,
	app_id: 1,
	target_id: id,
	target_type: 'Organization',
	permissions: {},
	events: [],
	created_at: '2026-01-01T00:00:00Z',
	updated_at: '2026-01-01T00:00:00Z',
	single_file_name: null,
	app_slug: 'fixture',
	suspended_by: null,
	suspended_at: null,
});

describe('App and OAuthApp adapters', () => {
	test('accepts standalone SDK instances with their core clients', async () => {
		const app = fromApp(new StandaloneApp({ appId: 1, privateKey: 'unused' }));
		const oauth = fromOAuthApp(new StandaloneOAuthApp({ clientId: 'id', clientSecret: 'secret' }));
		const installation = await Effect.runPromise(app.getInstallationOctokit(17));
		const user = await Effect.runPromise(oauth.getUserOctokit({ token: 'user', scopes: [] }));
		expect(await Effect.runPromise(installation.use((raw) => typeof raw.request))).toBe('function');
		expect(await Effect.runPromise(user.use((raw) => typeof raw.request))).toBe('function');
	});
	test('preserves optional App getters and wraps the original installation client', async () => {
		const app = new App({ appId: 1, privateKey: 'unused' });
		const installation = new Octokit({ auth: 'installation-token' });
		app.getInstallationOctokit = async () => installation;
		const adapted = fromApp(app);
		expect(() => adapted.oauth).toThrow();
		expect(() => adapted.webhooks).toThrow();
		const child = await Effect.runPromise(adapted.getInstallationOctokit(42));
		expect(await Effect.runPromise(child.use((raw) => Promise.resolve(raw === installation)))).toBe(true);
	});

	test("creates fresh installation streams and keeps each client's identity", async () => {
		const app = new App({ appId: 1, privateKey: 'unused' });
		const first = new Octokit();
		const second = new Octokit();
		let pulls = 0;
		app.eachInstallation.iterator = () => ({
			async *[Symbol.asyncIterator]() {
				pulls++;
				yield { octokit: first, installation: installationFixture(1) };
				pulls++;
				yield { octokit: second, installation: installationFixture(2) };
			},
		});
		const rows = fromApp(app).eachInstallation.iterator();
		const run = () => Effect.runPromise(Stream.runCollect(Stream.take(rows, 1)));
		for (const row of await run()) {
			expect(row.installation.id).toBe(1);
			expect(await Effect.runPromise(row.octokit.use((raw) => Promise.resolve(raw === first)))).toBe(true);
		}
		await run();
		expect(pulls).toBe(2);
		const result = await Effect.runPromise(
			Effect.flip(fromApp(app).eachInstallation(() => Effect.fail('stop'))),
		);
		expect(result).toBe('stop');
		expect(pulls).toBe(3);
		const thrown = new Error('callback failed');
		const sync = await Effect.runPromise(
			Effect.flip(
				fromApp(app).eachInstallation(() => {
					throw thrown;
				}),
			),
		);
		const asyncFailure = await Effect.runPromise(
			Effect.flip(
				fromApp(app).eachInstallation(async () => {
					throw thrown;
				}),
			),
		);
		expect(sync._tag).toBe('UnknownError');
		expect(asyncFailure._tag).toBe('UnknownError');
		expect(sync.originalCause).toBe(thrown);
		expect(asyncFailure.originalCause).toBe(thrown);
	});

	test('preserves explicit OAuth state and defers generated state', async () => {
		const oauth = fromOAuthApp(new OAuthApp({ clientId: 'id', clientSecret: 'secret' }));
		const explicit = oauth.getWebFlowAuthorizationUrl({ state: 'chosen' });
		expect(explicit.state).toBe('chosen');
		const deferred = oauth.getWebFlowAuthorizationUrlEffect({});
		const one = await Effect.runPromise(deferred);
		const two = await Effect.runPromise(deferred);
		expect(one.state).not.toBe(two.state);
	});

	test('standalone OAuth requests run lazily with the supplied request', async () => {
		let calls = 0;
		const request = standaloneRequest.defaults({
			request: {
				fetch: async () => {
					calls++;
					throw new Error('offline');
				},
			},
		});
		const action = createDeviceCode({ clientType: 'oauth-app', clientId: 'id', request });
		expect(calls).toBe(0);
		const error = await Effect.runPromise(Effect.flip(action));
		expect(error._tag).toBe('TransportError');
		expect(calls).toBe(1);
	});

	test('real installation clients keep separate auth and share the app token cache', async () => {
		const tokens: string[] = [];
		const authorization: string[] = [];
		const CustomOctokit = Octokit.defaults({
			request: {
				fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
					const request = new Request(input, init);
					const match = new URL(request.url).pathname.match(/installations\/(\d+)\/access_tokens/);
					if (match) {
						tokens.push(match[1]);
						return Response.json(
							{
								token: `installation-${match[1]}`,
								expires_at: '2099-01-01T00:00:00Z',
								permissions: {},
								repository_selection: 'all',
							},
							{ status: 201 },
						);
					}
					authorization.push(request.headers.get('authorization') ?? '');
					return Response.json({ login: 'test' });
				},
			},
		});
		const { privateKey } = generateKeyPairSync('rsa', {
			modulusLength: 2048,
			privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
			publicKeyEncoding: { type: 'spki', format: 'pem' },
		});
		const app = fromApp(
			new App({
				appId: 1,
				privateKey,
				Octokit: CustomOctokit,
				oauth: { clientId: 'id', clientSecret: 'secret' },
				webhooks: { secret: 'secret' },
			}),
		);
		const first = await Effect.runPromise(app.getInstallationOctokit(1));
		const second = await Effect.runPromise(app.getInstallationOctokit(2));
		const firstAgain = await Effect.runPromise(app.getInstallationOctokit(1));
		for (const client of [first, second, firstAgain]) await Effect.runPromise(client.request('GET /user'));
		expect(tokens).toEqual(['1', '2']);
		expect(authorization).toEqual(['token installation-1', 'token installation-2', 'token installation-1']);
		expect(await Effect.runPromise(first.use((raw) => raw instanceof CustomOctokit))).toBe(true);
		const user = await Effect.runPromise(app.oauth.getUserOctokit({ token: 'nested-user' }));
		await Effect.runPromise(user.request('GET /user'));
		expect(authorization.at(-1)).toBe('token nested-user');
		expect(await Effect.runPromise(user.use((raw) => raw instanceof CustomOctokit))).toBe(true);
		expect(typeof app.webhooks.verifyAndReceive).toBe('function');
	});

	test('OAuth user clients retain token identity and await token listeners', async () => {
		const authorization: string[] = [];
		const CustomOctokit = Octokit.defaults({
			request: {
				fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
					authorization.push(new Request(input, init).headers.get('authorization') ?? '');
					return Response.json({ login: 'test' });
				},
			},
		});
		const oauth = fromOAuthApp(
			new OAuthApp({ clientId: 'id', clientSecret: 'secret', Octokit: CustomOctokit }),
		);
		const events: string[] = [];
		oauth.onRaw('token.created', ({ token }) => {
			events.push(token);
		});
		const first = await Effect.runPromise(oauth.getUserOctokit({ token: 'user-one', scopes: [] }));
		const second = await Effect.runPromise(oauth.getUserOctokit({ token: 'user-two', scopes: ['repo'] }));
		await Effect.runPromise(first.request('GET /user'));
		await Effect.runPromise(second.request('GET /user'));
		expect(events).toEqual(['user-one', 'user-two']);
		expect(authorization).toEqual(['token user-one', 'token user-two']);
		expect(await Effect.runPromise(first.use((raw) => raw instanceof CustomOctokit))).toBe(true);
	});

	test('OAuth listener failures propagate and duplicate registrations are preserved', async () => {
		const oauth = fromOAuthApp(new OAuthApp({ clientId: 'id', clientSecret: 'secret' }));
		let count = 0;
		const listener = () => {
			count++;
		};
		oauth.onRaw('token.created', listener);
		oauth.onRaw('token.created', listener);
		oauth.onRaw('token.created', async () => {
			throw new Error('listener failed');
		});
		const failure = await Effect.runPromise(Effect.flip(oauth.getUserOctokit({ token: 'user', scopes: [] })));
		expect(count).toBe(2);
		expect(failure._tag).toBe('UnknownError');
		expect(failure.originalCause).toEqual(new Error('listener failed'));
	});

	test('scoped listeners start independently and report every failure', async () => {
		const oauth = fromOAuthApp(new OAuthApp({ clientId: 'id', clientSecret: 'secret' }));
		const gate = Promise.withResolvers<void>();
		const calls: string[] = [];
		const failure = await Effect.runPromise(
			Effect.gen(function* () {
				yield* oauth.onScoped('token.created', () =>
					Effect.gen(function* () {
						yield* Effect.promise(() => gate.promise);
						calls.push('first');
						return yield* Effect.fail('first failed');
					}),
				);
				yield* oauth.onScoped('token.created', () =>
					Effect.gen(function* () {
						calls.push('second');
						gate.resolve();
						return yield* Effect.fail('second failed');
					}),
				);
				return yield* Effect.flip(oauth.getUserOctokit({ token: 'test', scopes: [] }));
			}).pipe(Effect.scoped),
		);
		expect(calls).toEqual(['second', 'first']);
		expect(failure.originalCause).toBeInstanceOf(AggregateError);
		if (!(failure.originalCause instanceof AggregateError))
			throw new Error('Expected aggregated listener failures');
		expect(failure.originalCause.errors).toHaveLength(2);
	});

	test('OAuth Effect listeners capture services and are awaited by token creation', async () => {
		class Recorder extends Context.Service<Recorder, { values: string[] }>()('test/Recorder') {}
		const oauth = fromOAuthApp(new OAuthApp({ clientId: 'id', clientSecret: 'secret' }));
		const recorder: { values: string[] } = { values: [] };
		const { promise: gate, resolve: release } = Promise.withResolvers<void>();
		const { promise: started, resolve: entered } = Promise.withResolvers<void>();
		const registration = oauth.on('token.created', (event) =>
			Effect.gen(function* () {
				const service = yield* Recorder;
				service.values.push(event.token);
				entered();
				yield* Effect.promise(() => gate);
			}),
		);
		await Effect.runPromise(registration.pipe(Effect.provideService(Recorder, recorder)));
		let finished = false;
		const user = Effect.runPromise(oauth.getUserOctokit({ token: 'user', scopes: [] })).then(() => {
			finished = true;
		});
		await started;
		expect(recorder.values).toEqual(['user']);
		expect(finished).toBe(false);
		release();
		await user;
		expect(finished).toBe(true);
	});

	test('OAuth Effect listener failures propagate through token creation', async () => {
		const oauth = fromOAuthApp(new OAuthApp({ clientId: 'id', clientSecret: 'secret' }));
		await Effect.runPromise(oauth.on('token.created', () => Effect.fail('listener failure')));
		const failure = await Effect.runPromise(Effect.flip(oauth.getUserOctokit({ token: 'user', scopes: [] })));
		expect(failure._tag).toBe('UnknownError');
		expect(String(failure.originalCause)).toContain('listener failure');
	});

	test('interrupting an opaque App iterator stops future pulls while the current pull finishes', async () => {
		const app = new App({ appId: 1, privateKey: 'unused' });
		const { promise: entered, resolve: started } = Promise.withResolvers<void>();
		const { promise: gate, resolve: release } = Promise.withResolvers<void>();
		let pulls = 0;
		let finished = false;
		app.eachInstallation.iterator = () => ({
			async *[Symbol.asyncIterator]() {
				try {
					pulls++;
					started();
					await gate;
					yield { octokit: new Octokit(), installation: installationFixture(1) };
					pulls++;
				} finally {
					finished = true;
				}
			},
		});
		const fiber = Effect.runFork(Stream.runCollect(fromApp(app).eachInstallation.iterator()));
		await entered;
		await Effect.runPromise(Fiber.interrupt(fiber));
		expect(finished).toBe(false);
		release();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(finished).toBe(true);
		expect(pulls).toBe(1);
	});
});
