import { expect, spyOn, test } from 'bun:test';
import { createAppAuth } from '@octokit/auth-app';
import type {
	GitHubAppUserAuthentication,
	GitHubAppUserAuthenticationWithExpiration,
	OAuthAppUserAuthentication,
} from '@octokit/auth-oauth-app';
import { createOAuthAppAuth } from '@octokit/auth-oauth-app';
import { Octokit as CoreOctokit } from '@octokit/core';
import { OAuthApp } from '@octokit/oauth-app';
import { request } from '@octokit/request';
import { Effect, Exit, Fiber, Scope } from 'effect';
import { Octokit } from 'octokit';
import { bindAppStrategy, bindOAuthAppStrategy, fromOctokit } from '../../src/index.ts';
import { fromOAuthApp, standaloneOAuth } from '../../src/octokit/oauth/index.ts';

const clientId = 'client';
const clientSecret = 'test-secret';
const token = 'existing-token';
const credentials = { clientId, clientSecret };

function oauthTransport() {
	const requests: string[] = [];
	const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
		const req = new Request(input, init);
		const path = new URL(req.url).pathname;
		requests.push(`${req.method} ${path}`);
		switch (`${req.method} ${path}`) {
			case 'POST /login/device/code':
				return Response.json({ device_code: 'device-code', user_code: 'ABCD', interval: 0 });
			case 'POST /login/oauth/access_token': {
				const body = await req.text();
				const access_token = body.includes('device_code') ? 'device-token' : 'web-token';
				return Response.json({ access_token, scope: 'repo', token_type: 'bearer' });
			}
			case 'POST /applications/client/token':
				return Response.json({ token: 'checked-token', scopes: ['repo'] });
			case 'PATCH /applications/client/token':
				return Response.json({ token: 'reset-token', scopes: ['repo'] });
			case 'DELETE /applications/client/token':
			case 'DELETE /applications/client/grant':
				return new Response(null, { status: 204 });
			default:
				throw new Error(`Unexpected request ${req.method} ${path}`);
		}
	};
	return {
		requests,
		request: request.defaults({ request: { fetch } }),
		Octokit: Octokit.defaults({ request: { fetch }, throttle: { enabled: false } }),
	};
}

test('OAuth App facades lift web and device token creation for both app types', async () => {
	const transport = oauthTransport();
	const oauth = fromOAuthApp(new OAuthApp({ ...credentials, Octokit: transport.Octokit }));
	const github = fromOAuthApp(
		new OAuthApp({ ...credentials, clientType: 'github-app', Octokit: transport.Octokit }),
	);
	const verifications: string[] = [];
	const onVerification = ({ user_code }: { user_code: string }) => {
		verifications.push(user_code);
	};
	const oauthWeb = oauth.createToken({ code: 'code' });
	const oauthDevice = oauth.createToken({ onVerification, scopes: ['repo'] });
	const githubWeb = github.createToken({ code: 'code' });
	const githubDevice = github.createToken({ onVerification });
	expect(transport.requests).toEqual([]);

	expect((await Effect.runPromise(oauthWeb)).authentication).toMatchObject({
		clientType: 'oauth-app',
		token: 'web-token',
		scopes: ['repo'],
	});
	expect((await Effect.runPromise(oauthDevice)).authentication).toMatchObject({
		clientType: 'oauth-app',
		token: 'device-token',
		scopes: ['repo'],
	});
	expect((await Effect.runPromise(githubWeb)).authentication).toMatchObject({
		clientType: 'github-app',
		token: 'web-token',
	});
	expect((await Effect.runPromise(githubDevice)).authentication).toMatchObject({
		clientType: 'github-app',
		token: 'device-token',
	});
	expect(verifications).toEqual(['ABCD', 'ABCD']);
});

test('OAuth App facades retain checked and reset token results for both app types', async () => {
	const transport = oauthTransport();
	const oauth = fromOAuthApp(new OAuthApp({ ...credentials, Octokit: transport.Octokit }));
	const github = fromOAuthApp(
		new OAuthApp({ ...credentials, clientType: 'github-app', Octokit: transport.Octokit }),
	);
	const outcomes = [
		[
			oauth.type,
			await Effect.runPromise(oauth.checkToken({ token })),
			await Effect.runPromise(oauth.resetToken({ token })),
		],
		[
			github.type,
			await Effect.runPromise(github.checkToken({ token })),
			await Effect.runPromise(github.resetToken({ token })),
		],
	] as const;
	for (const [clientType, checked, reset] of outcomes) {
		expect(checked.data.token).toBe('checked-token');
		expect(checked.authentication).toMatchObject({ clientType, token });
		expect(reset.data.token).toBe('reset-token');
		expect(reset.authentication).toMatchObject({ clientType, token: 'reset-token' });
		expect('scopes' in checked.authentication).toBe(clientType === 'oauth-app');
		expect('scopes' in reset.authentication).toBe(clientType === 'oauth-app');
	}
	expect(transport.requests).toEqual([
		'POST /applications/client/token',
		'PATCH /applications/client/token',
		'POST /applications/client/token',
		'PATCH /applications/client/token',
	]);
});

test('standalone exchanges distinguish app types and device exchanges with and without a secret', async () => {
	const transport = oauthTransport();
	const options = { clientId, request: transport.request, code: 'code' };
	const withSecret = { ...options, clientSecret };
	const oauth = { clientType: 'oauth-app' as const };
	const github = { clientType: 'github-app' as const };
	const webOAuth = await Effect.runPromise(standaloneOAuth.exchangeWebFlowCode({ ...withSecret, ...oauth }));
	const webGitHub = await Effect.runPromise(
		standaloneOAuth.exchangeWebFlowCode({ ...withSecret, ...github }),
	);
	const deviceOAuth = await Effect.runPromise(
		standaloneOAuth.exchangeDeviceCode({ ...withSecret, ...oauth }),
	);
	const deviceGitHub = await Effect.runPromise(
		standaloneOAuth.exchangeDeviceCode({ ...withSecret, ...github }),
	);
	const publicDeviceOAuth = await Effect.runPromise(
		standaloneOAuth.exchangeDeviceCode({ ...options, ...oauth }),
	);
	const publicDeviceGitHub = await Effect.runPromise(
		standaloneOAuth.exchangeDeviceCode({ ...options, ...github }),
	);

	expect(webOAuth.authentication).toMatchObject({
		...oauth,
		clientSecret,
		token: 'web-token',
		scopes: ['repo'],
	});
	expect(webGitHub.authentication).toMatchObject({ ...github, clientSecret, token: 'web-token' });
	expect(deviceOAuth.authentication).toMatchObject({
		...oauth,
		clientSecret,
		token: 'device-token',
		scopes: ['repo'],
	});
	expect(deviceGitHub.authentication).toMatchObject({ ...github, clientSecret, token: 'device-token' });
	expect(publicDeviceOAuth.authentication).toMatchObject({
		...oauth,
		token: 'device-token',
		scopes: ['repo'],
	});
	expect(publicDeviceGitHub.authentication).toMatchObject({ ...github, token: 'device-token' });
	expect(publicDeviceOAuth.authentication).not.toHaveProperty('clientSecret');
	expect(publicDeviceGitHub.authentication).not.toHaveProperty('clientSecret');
	expect(webGitHub.authentication).not.toHaveProperty('scopes');
	expect(deviceGitHub.authentication).not.toHaveProperty('scopes');
	expect(publicDeviceGitHub.authentication).not.toHaveProperty('scopes');
});

test('standalone token and authorization operations preserve both app types and use the correct route', async () => {
	const transport = oauthTransport();
	const common = { ...credentials, request: transport.request, token };
	const oauth = { ...common, clientType: 'oauth-app' as const };
	const github = { ...common, clientType: 'github-app' as const };
	const checked = await Effect.runPromise(standaloneOAuth.checkToken(oauth));
	const checkedGitHub = await Effect.runPromise(standaloneOAuth.checkToken(github));
	const reset = await Effect.runPromise(standaloneOAuth.resetToken(oauth));
	const resetGitHub = await Effect.runPromise(standaloneOAuth.resetToken(github));
	expect(checked.authentication).toMatchObject({ clientType: 'oauth-app', token, scopes: ['repo'] });
	expect(checkedGitHub.authentication).toMatchObject({ clientType: 'github-app', token });
	expect(reset.authentication).toMatchObject({
		clientType: 'oauth-app',
		token: 'reset-token',
		scopes: ['repo'],
	});
	expect(resetGitHub.authentication).toMatchObject({ clientType: 'github-app', token: 'reset-token' });
	expect(await Effect.runPromise(standaloneOAuth.deleteToken(oauth))).toHaveProperty('status', 204);
	expect(await Effect.runPromise(standaloneOAuth.deleteToken(github))).toHaveProperty('status', 204);
	expect(await Effect.runPromise(standaloneOAuth.deleteAuthorization(oauth))).toHaveProperty('status', 204);
	expect(await Effect.runPromise(standaloneOAuth.deleteAuthorization(github))).toHaveProperty('status', 204);
	expect(transport.requests).toEqual([
		'POST /applications/client/token',
		'POST /applications/client/token',
		'PATCH /applications/client/token',
		'PATCH /applications/client/token',
		'DELETE /applications/client/token',
		'DELETE /applications/client/token',
		'DELETE /applications/client/grant',
		'DELETE /applications/client/grant',
	]);
});

test('both deferred authorization helpers retain app-specific results and generate state per run', async () => {
	const oauth = { clientId, clientType: 'oauth-app' as const, scopes: ['repo'], state: 'chosen' };
	const github = { clientId, clientType: 'github-app' as const };
	expect(await Effect.runPromise(standaloneOAuth.getWebFlowAuthorizationUrlEffect(oauth))).toEqual(
		standaloneOAuth.getWebFlowAuthorizationUrl(oauth),
	);
	expect(await Effect.runPromise(standaloneOAuth.oauthAuthorizationUrlEffect(oauth))).toEqual(
		standaloneOAuth.oauthAuthorizationUrl(oauth),
	);
	const webFlow = standaloneOAuth.getWebFlowAuthorizationUrlEffect(github);
	const authorization = standaloneOAuth.oauthAuthorizationUrlEffect(github);
	const webFlowResult = await Effect.runPromise(webFlow);
	const authorizationResult = await Effect.runPromise(authorization);
	expect(webFlowResult).toEqual(
		standaloneOAuth.getWebFlowAuthorizationUrl({ ...github, state: webFlowResult.state }),
	);
	expect(authorizationResult).toEqual(
		standaloneOAuth.oauthAuthorizationUrl({ ...github, state: authorizationResult.state }),
	);
	expect(webFlowResult.state).not.toEqual((await Effect.runPromise(webFlow)).state);
	expect(authorizationResult.state).not.toEqual((await Effect.runPromise(authorization)).state);
});

test('client auth preserves the receiver, arguments and results for overloaded authenticators', async () => {
	const args: Array<[string | number, boolean | undefined]> = [];
	const raw = {
		prefix: 'client',
		auth: authenticate,
	};
	function authenticate(this: typeof raw, value: string): Promise<string>;
	function authenticate(this: typeof raw, value: number, double: boolean): Promise<number>;
	async function authenticate(this: { prefix: string }, value: string | number, double?: boolean) {
		args.push([value, double]);
		return typeof value === 'string' ? `${this.prefix}:${value}` : value * (double ? 2 : 1);
	}

	const { auth } = fromOctokit(raw);
	const custom = auth('token');
	const doubled = auth(21, true);
	expect(args).toEqual([]);
	expect(await Effect.runPromise(custom)).toBe('client:token');
	expect(await Effect.runPromise(doubled)).toBe(42);
	expect(args).toEqual([
		['token', undefined],
		[21, true],
	]);
});

test('GitHub App authentication distinguishes JWT, application credentials and both OAuth flows', async () => {
	const transport = oauthTransport();
	const createJwt = async () => ({ jwt: 'app-jwt', expiresAt: '2099-01-01T00:00:00Z' });
	const auth = bindAppStrategy(
		createAppAuth({ ...credentials, appId: 7, createJwt, request: transport.request }),
	);
	const jwt = await Effect.runPromise(auth({ type: 'app', createJwt }));
	const app = await Effect.runPromise(auth({ type: 'oauth-app' }));
	const web = await Effect.runPromise(auth({ type: 'oauth-user', code: 'code' }));
	const device = await Effect.runPromise(auth({ type: 'oauth-user', onVerification: () => {} }));
	const webFactory = await Effect.runPromise(
		auth({ type: 'oauth-user', code: 'code', factory: (options: { code: string }) => options.code }),
	);
	const deviceFactory = await Effect.runPromise(
		auth({
			type: 'oauth-user',
			onVerification: () => {},
			factory: (options: { clientType: string }) => options.clientType,
		}),
	);
	expect(jwt).toEqual({ type: 'app', appId: 7, token: 'app-jwt', expiresAt: '2099-01-01T00:00:00Z' });
	expect(app).toMatchObject({ type: 'oauth-app', clientType: 'github-app', clientId });
	expect(web).toMatchObject({ clientType: 'github-app', token: 'web-token' });
	expect(device).toMatchObject({ clientType: 'github-app', token: 'device-token' });
	expect(webFactory).toBe('code');
	expect(deviceFactory).toBe('github-app');
	expect(
		(await Effect.runPromise(auth.hook(transport.request, 'POST /applications/client/token'))).data,
	).toEqual({ token: 'checked-token', scopes: ['repo'] });
});

test('OAuth App authenticators distinguish both client types, auth flows, and factories', async () => {
	const transport = oauthTransport();
	const common = { ...credentials, request: transport.request };
	const oauth = bindOAuthAppStrategy(createOAuthAppAuth(common));
	const github = bindOAuthAppStrategy(createOAuthAppAuth({ ...common, clientType: 'github-app' }));
	const verified: string[] = [];
	const deviceOptions = {
		type: 'oauth-user' as const,
		onVerification: ({ user_code }: { user_code: string }) => {
			verified.push(user_code);
		},
	};
	const webOptions = { type: 'oauth-user' as const, code: 'web-code' };
	type UserAuthentication =
		OAuthAppUserAuthentication | GitHubAppUserAuthentication | GitHubAppUserAuthenticationWithExpiration;
	for (const [auth, clientType] of [
		[oauth, 'oauth-app'],
		[github, 'github-app'],
	] as const) {
		expect(await Effect.runPromise(auth({ type: 'oauth-app' }))).toMatchObject({
			clientType,
			clientId,
			type: 'oauth-app',
		});
		expect(await Effect.runPromise<UserAuthentication, unknown>(auth(webOptions))).toMatchObject({
			clientType,
			token: 'web-token',
		});
		expect(await Effect.runPromise<UserAuthentication, unknown>(auth(deviceOptions))).toMatchObject({
			clientType,
			token: 'device-token',
		});
		expect(
			(await Effect.runPromise(auth.hook(transport.request, 'POST /applications/client/token'))).data,
		).toEqual({ token: 'checked-token', scopes: ['repo'] });
	}
	expect(verified).toEqual(['ABCD', 'ABCD']);
	expect(
		await Effect.runPromise(oauth({ ...webOptions, factory: (options: { code: string }) => options.code })),
	).toBe('web-code');
	expect(
		await Effect.runPromise(github({ ...webOptions, factory: (options: { code: string }) => options.code })),
	).toBe('web-code');
	expect(
		await Effect.runPromise(
			oauth({ ...deviceOptions, factory: (options: { clientType: string }) => options.clientType }),
		),
	).toBe('oauth-app');
	expect(
		await Effect.runPromise(
			github({ ...deviceOptions, factory: (options: { clientType: string }) => options.clientType }),
		),
	).toBe('github-app');
});

test('scoped OAuth listeners share an app and event but isolate other apps and registrations', async () => {
	const transport = oauthTransport();
	const source = new OAuthApp({ ...credentials, Octokit: transport.Octokit });
	const on = spyOn(source, 'on');
	const oauth = fromOAuthApp(source);
	const sameApp = fromOAuthApp(source);
	const github = fromOAuthApp(new OAuthApp({ ...credentials, clientType: 'github-app' }));
	const seen: string[] = [];

	await Effect.runPromise(
		Effect.gen(function* () {
			yield* oauth.onScoped(['token.created', 'authorization.deleted'], ({ token }) =>
				Effect.sync(() => seen.push(`outer:${token}`)),
			);
			yield* github.onScoped('token.created', ({ token, octokit }) =>
				Effect.gen(function* () {
					const raw = yield* octokit.use((client) => client);
					expect(raw).toBeInstanceOf(CoreOctokit);
					expect(raw).not.toBeInstanceOf(Octokit);
					seen.push(`github:${token}`);
				}),
			);
			yield* Effect.scoped(
				Effect.gen(function* () {
					yield* sameApp.onScoped('token.created', ({ token, scopes }) =>
						Effect.sync(() => seen.push(`inner:${token}:${scopes?.join(',')}`)),
					);
					yield* sameApp.getUserOctokit({ token: 'oauth-one', scopes: ['repo'] });
					yield* github.getUserOctokit({ token: 'github-one' });
				}),
			);
			yield* oauth.getUserOctokit({ token: 'oauth-two', scopes: [] });
			yield* oauth.deleteAuthorization({ token: 'removed' });
		}).pipe(Effect.scoped),
	);
	await Effect.runPromise(oauth.getUserOctokit({ token: 'closed', scopes: [] }));
	expect(on).toHaveBeenCalledTimes(2);
	expect(seen).toEqual([
		'outer:oauth-one',
		'inner:oauth-one:repo',
		'github:github-one',
		'outer:oauth-two',
		'outer:removed',
	]);
});

test('interrupting a token exchange aborts the request and ignores a late fetch response', async () => {
	const started = Promise.withResolvers<AbortSignal>();
	const response = Promise.withResolvers<Response>();
	const source = new OAuthApp({
		...credentials,
		Octokit: Octokit.defaults({
			throttle: { enabled: false },
			retry: { enabled: false },
			request: {
				fetch: (_input: RequestInfo | URL, init?: RequestInit) => {
					if (!init?.signal) throw new Error('Missing OAuth request signal');
					started.resolve(init.signal);
					return response.promise;
				},
			},
		}),
	});
	const sdkCall = spyOn(source, 'createToken');
	const oauth = fromOAuthApp(source);
	const scope = await Effect.runPromise(Scope.make());
	let events = 0;
	try {
		await Effect.runPromise(
			oauth.onScoped('token.created', () => Effect.sync(() => events++)).pipe(Scope.provide(scope)),
		);
		const fiber = Effect.runFork(oauth.createToken({ code: 'code', request: source.octokit.request }));
		const signal = await started.promise;
		await Effect.runPromise(Fiber.interrupt(fiber));
		expect(signal.aborted).toBe(true);
		response.resolve(Response.json({ access_token: 'late', scope: 'repo' }));
		const upstream = sdkCall.mock.results[0]?.value;
		if (!(upstream instanceof Promise)) throw new Error('Missing SDK exchange');
		expect(
			await upstream.then(
				() => 'completed',
				() => 'aborted',
			),
		).toBe('aborted');
		expect(events).toBe(0);
	} finally {
		await Effect.runPromise(Scope.close(scope, Exit.void));
	}
});

test('interrupting a token exchange while Octokit reads the body suppresses token.created', async () => {
	const reading = Promise.withResolvers<void>();
	const body = Promise.withResolvers<Uint8Array>();
	const response = new Response(
		new ReadableStream<Uint8Array>(
			{
				async pull(controller) {
					reading.resolve();
					controller.enqueue(await body.promise);
					controller.close();
				},
			},
			{ highWaterMark: 0 },
		),
		{ headers: { 'content-type': 'application/json' } },
	);
	const transport = oauthTransport();
	const source = new OAuthApp({ ...credentials, Octokit: transport.Octokit });
	const sdkCall = spyOn(source, 'createToken');
	let events = 0;
	source.on('token.created', () => {
		events++;
	});
	const override = request.defaults({ request: { fetch: async () => response } });
	const fiber = Effect.runFork(fromOAuthApp(source).createToken({ code: 'code', request: override }));
	await reading.promise;
	await Effect.runPromise(Fiber.interrupt(fiber));
	body.resolve(new TextEncoder().encode('{"access_token":"late","scope":"repo"}'));

	const upstream = sdkCall.mock.results[0]?.value;
	if (!(upstream instanceof Promise)) throw new Error('Missing SDK exchange');
	expect(
		await upstream.then(
			() => 'completed',
			() => 'aborted',
		),
	).toBe('aborted');
	expect(events).toBe(0);
});

test('OAuth token creation preserves the exchange request override and its cancellation signal', async () => {
	const transport = oauthTransport();
	const oauth = fromOAuthApp(new OAuthApp({ ...credentials, Octokit: transport.Octokit }));
	const controller = new AbortController();
	const exchanges: string[] = [];
	const override = request.defaults({
		baseUrl: 'https://exchange.example/api/v3',
		headers: { 'x-exchange': 'custom' },
		request: {
			signal: controller.signal,
			fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
				const outgoing = new Request(input, init);
				exchanges.push(`${outgoing.url} ${outgoing.headers.get('x-exchange')}`);
				return Response.json({ access_token: 'custom-token', scope: 'repo' });
			},
		},
	});
	const exchange = oauth.createToken({ code: 'code', request: override });
	expect((await Effect.runPromise(exchange)).authentication.token).toBe('custom-token');
	controller.abort();
	expect(await Effect.runPromise(Effect.flip(exchange))).toMatchObject({ _tag: 'Cancelled' });
	expect(exchanges).toEqual(['https://exchange.example/login/oauth/access_token custom']);
	expect(transport.requests).toEqual([]);
});

test('closing a scope interrupts an active OAuth listener and permits re-registration', async () => {
	const source = new OAuthApp({ ...credentials, Octokit: oauthTransport().Octokit });
	const on = spyOn(source, 'on');
	const oauth = fromOAuthApp(source);
	const started = Promise.withResolvers<void>();
	const scope = await Effect.runPromise(Scope.make());
	let interrupted = false;
	const handler = Effect.sync(() => started.resolve()).pipe(
		Effect.andThen(Effect.never),
		Effect.onInterrupt(() =>
			Effect.sync(() => {
				interrupted = true;
			}),
		),
	);
	await Effect.runPromise(oauth.onScoped('token.created', () => handler).pipe(Scope.provide(scope)));
	const first = Effect.runPromiseExit(oauth.createToken({ code: 'first' }));
	await started.promise;
	await Effect.runPromise(Scope.close(scope, Exit.void));
	expect(interrupted).toBe(true);
	expect(Exit.isFailure(await first)).toBe(true);
	const seen: string[] = [];
	await Effect.runPromise(
		Effect.scoped(
			Effect.gen(function* () {
				yield* oauth.onScoped('token.created', ({ token }) => Effect.sync(() => seen.push(token)));
				yield* oauth.createToken({ code: 'second' });
			}),
		),
	);
	expect(seen).toEqual(['web-token']);
	expect(on).toHaveBeenCalledTimes(1);
});

test('implicit token exchange uses the auth strategy transport', async () => {
	const client = oauthTransport();
	const strategy = oauthTransport();
	const source = new OAuthApp({ ...credentials, Octokit: client.Octokit });
	Object.assign(source.octokit, {
		auth: createOAuthAppAuth({ ...credentials, clientType: 'oauth-app', request: strategy.request }),
	});
	await Effect.runPromise(fromOAuthApp(source).createToken({ code: 'code' }));
	expect(strategy.requests).toEqual(['POST /login/oauth/access_token']);
	expect(client.requests).toEqual([]);
});

test('OAuthApp can publish after interruption once auth has received the token', async () => {
	const transport = oauthTransport();
	const source = new OAuthApp({ ...credentials, Octokit: transport.Octokit });
	const auth = source.octokit.auth.bind(source.octokit);
	const exchanged = Promise.withResolvers<void>();
	const resume = Promise.withResolvers<void>();
	const published = Promise.withResolvers<void>();
	Object.assign(source.octokit, {
		async auth(options: object) {
			const result = await auth(options);
			exchanged.resolve();
			await resume.promise;
			return result;
		},
	});
	source.on('token.created', () => published.resolve());
	const fiber = Effect.runFork(
		fromOAuthApp(source).createToken({ code: 'code', request: transport.request }),
	);
	await exchanged.promise;
	await Effect.runPromise(Fiber.interrupt(fiber));
	resume.resolve();
	await published.promise;
});
