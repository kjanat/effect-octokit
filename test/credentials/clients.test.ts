import { expect, test } from 'bun:test';
import { generateKeyPairSync, verify } from 'node:crypto';
import { ConfigProvider, Context, Effect, Fiber, Layer, Redacted, Stream } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';
import { actionsLayer, makeActionsClient } from '../../src/actions.ts';
import { appJwt, makeApp } from '../../src/app.ts';
import { layerWithTokenProvider } from '../../src/auth.ts';
import { GitHub } from '../../src/index.ts';

const user = Effect.flatMap(GitHub, (client) => client.request('GET /user'));

test('app JWTs verify with PKCS#1 and PKCS#8 keys and use the issuer and clock', async () => {
	const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	for (const type of ['pkcs1', 'pkcs8'] as const) {
		const jwt = await Effect.runPromise(
			appJwt({
				appId: 'Iv1.test',
				privateKey: Redacted.make(privateKey.export({ format: 'pem', type }).toString()),
			}).pipe(Effect.provide(TestClock.layer())),
		);
		const [header, claims, signature] = Redacted.value(jwt).split('.');
		expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
		expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({
			iat: -60,
			exp: 540,
			iss: 'Iv1.test',
		});
		expect(
			verify(
				'RSA-SHA256',
				Buffer.from(`${header}.${claims}`),
				publicKey,
				Buffer.from(signature, 'base64url'),
			),
		).toBe(true);
	}
	const failure = await Effect.runPromise(
		Effect.flip(appJwt({ appId: 1, privateKey: 'invalid-fixture-key' })),
	);
	expect(failure._tag).toBe('GitHubError');
	expect(String(failure)).not.toContain('invalid-fixture-key');
});

test('App signing bounds PEM input and rejects RSA keys under 2048 bits', async () => {
	const sign = (privateKey: string) => appJwt({ appId: 1, privateKey });
	const exportPem = (modulusLength: number) =>
		generateKeyPairSync('rsa', { modulusLength })
			.privateKey.export({ format: 'pem', type: 'pkcs8' })
			.toString();
	const pem = exportPem(2048).padEnd(8192);
	expect(Redacted.isRedacted(await Effect.runPromise(sign(pem)))).toBe(true);
	for (const invalid of [pem.padEnd(8193), exportPem(1024)]) {
		const failure = await Effect.runPromise(Effect.flip(sign(invalid)));
		expect(failure._tag).toBe('GitHubError');
		expect(failure.message).toBe('Could not sign the GitHub App JWT');
	}
});

test('app JWT signing rejects an incomplete PEM with a long whitespace prefix', async () => {
	const privateKey = `-----BEGIN RSA PRIVATE KEY-----${' '.repeat(100_000)}invalid`;
	const failure = await Effect.runPromise(Effect.flip(appJwt({ appId: 1, privateKey })));
	expect(failure._tag).toBe('GitHubError');
	expect(failure.message).toBe('Could not sign the GitHub App JWT');
});

test('app client shares installation credentials by authority, honors expiry and retries failed lookups', async () => {
	const exchanges: string[] = [];
	const app = await Effect.runPromise(
		makeApp({
			jwt: Effect.succeed('signed'),
			clientOptions: {
				fetch: async (url, init) => {
					exchanges.push(url);
					if (exchanges.length === 3)
						expect(await new Response(init.body).json()).toEqual({
							permissions: { issues: 'read' },
							repositories: ['a', 'b'],
						});
					expect(new Headers(init.headers).get('authorization')).toBe('Bearer signed');
					if (exchanges.length === 1) return Response.json({ token: 'hidden', expires_at: 'invalid' });
					if (exchanges.length === 2)
						return Response.json({ token: 'hidden', expires_at: '1969-12-01T00:00:00Z' });
					return Response.json({ token: String(exchanges.length), expires_at: '1970-01-01T01:00:00Z' });
				},
			},
		}),
	);
	await Effect.runPromise(
		Effect.gen(function* () {
			const credentials = app.installationToken(1, {
				permissions: { issues: 'read' },
				repositories: ['a', 'b'],
			});
			const invalid = yield* Effect.flip(credentials);
			expect(String(invalid)).not.toContain('hidden');
			expect((yield* Effect.flip(credentials)).message).toContain('expired');
			const tokens = yield* Effect.all(
				[
					credentials,
					app.installationToken(1, { repositories: ['b', 'a'], permissions: { issues: 'read' } }),
				],
				{ concurrency: 2 },
			);
			expect(tokens.map((token) => Redacted.value(token))).toEqual(['3', '3']);
			expect(Redacted.value(yield* app.installationToken(2))).toBe('4');
			expect(Redacted.value(yield* app.installationToken(1, { permissions: { issues: 'write' } }))).toBe('5');
			expect(Redacted.value(yield* credentials)).toBe('3');
			yield* app.invalidateInstallationToken(2);
			expect(Redacted.value(yield* app.installationToken(2))).toBe('6');
			expect(Redacted.value(yield* credentials)).toBe('3');
			yield* TestClock.adjust('59 minutes');
			expect(Redacted.value(yield* credentials)).toBe('7');
			expect((yield* Effect.flip(app.installationToken(-1))).message).toContain('Invalid');
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('app streams, webhook and installation layers use the right client on Enterprise', async () => {
	const baseUrl = 'https://git.example/api/v3';
	const calls: string[] = [];
	const app = await Effect.runPromise(
		makeApp({
			jwt: Effect.succeed('signed'),
			clientOptions: {
				baseUrl,
				fetch: async (url, init) => {
					const path = url.slice(baseUrl.length).split('?')[0];
					calls.push(path);
					const authorization = new Headers(init.headers).get('authorization');
					expect(authorization).toBe(path.startsWith('/app') ? 'Bearer signed' : 'Bearer installed');
					switch (path) {
						case '/app':
							return Response.json({ slug: 'sample' });
						case '/app/installations':
							return Response.json([{ id: 7 }, { id: 8 }]);
						case '/app/installations/7/access_tokens':
							return Response.json({ token: 'installed', expires_at: '2099-01-01T00:00:00Z' });
						case '/installation/repositories':
							return Response.json({ total_count: 1, repositories: [{ id: 2 }] });
						case '/user':
							return Response.json({ login: 'example' });
						default:
							throw new Error('unexpected path');
					}
				},
			},
		}),
	);
	expect(calls).toEqual([]);
	expect(await Effect.runPromise(app.installationUrl({ state: 'hello world', targetId: 1 }))).toBe(
		'https://git.example/apps/sample/installations/new?state=hello+world&target_id=1',
	);
	const rows = await Effect.runPromise(app.repositories().pipe(Stream.take(1), Stream.runCollect));
	expect(rows[0].repository.id).toBe(2);
	expect(calls).toEqual([
		'/app',
		'/app/installations',
		'/app/installations/7/access_tokens',
		'/installation/repositories',
	]);
	expect((await Effect.runPromise(Stream.runCollect(app.repositories(7)))).length).toBe(1);
	expect(await Effect.runPromise(app.clientForWebhook({ payload: {} }))).toBe(app.client);
	const child = await Effect.runPromise(app.clientForWebhook({ payload: { installation: { id: 7 } } }));
	expect((await Effect.runPromise(child.request('GET /user'))).data.login).toBe('example');
	expect((await Effect.runPromise(user.pipe(Effect.provide(app.installationLayer(7))))).data.login).toBe(
		'example',
	);
	expect(calls.filter((path) => path.endsWith('access_tokens'))).toHaveLength(1);
});

test('actions read configuration only on acquisition and allow explicit overrides', async () => {
	const config = ConfigProvider.layer(
		ConfigProvider.fromUnknown({ GITHUB_TOKEN: 'worker', GITHUB_API_URL: 'https://actions.example/api/v3' }),
	);
	const requests: string[] = [];
	const fetch = async (url: string, init: RequestInit) => {
		requests.push(`${url} ${new Headers(init.headers).get('authorization')}`);
		return Response.json({});
	};
	await Effect.runPromise(user.pipe(Effect.provide(actionsLayer({ fetch }).pipe(Layer.provide(config)))));
	const explicit = await Effect.runPromise(
		makeActionsClient({ fetch, auth: 'custom', baseUrl: 'https://custom.example' }).pipe(
			Effect.provide(config),
		),
	);
	await Effect.runPromise(explicit.request('GET /user'));
	expect(requests).toEqual([
		'https://actions.example/api/v3/user Bearer worker',
		'https://custom.example/user Bearer custom',
	]);
});

test('credential layer captures services and obtains fresh credentials with typed failures', async () => {
	class Source extends Context.Service<Source, { read: Effect.Effect<string | undefined, string> }>()(
		'Source',
	) {}
	const headers: Array<string | null> = [];
	const tokens = ['first', undefined];
	const provider = Effect.flatMap(Source, (s) => s.read);
	const three = Effect.gen(function* () {
		yield* user;
		yield* user;
		return yield* Effect.flip(user);
	});
	const failure = await Effect.runPromise(
		three.pipe(
			Effect.provide(
				layerWithTokenProvider(provider, {
					fetch: async (_url, init) => {
						headers.push(new Headers(init.headers).get('authorization'));
						return Response.json({});
					},
				}),
			),
			Effect.provideService(Source, {
				read: Effect.suspend(() =>
					tokens.length ? Effect.succeed(tokens.shift()) : Effect.fail('unavailable'),
				),
			}),
		),
	);
	expect(headers).toEqual(['Bearer first', null]);
	expect(failure.cause).toBe('unavailable');
});

test('interrupting a request cancels credential lookup before any HTTP request', async () => {
	const started = Promise.withResolvers<void>();
	let cancelled = false;
	let sends = 0;
	const token = Effect.callback<never>(() => {
		started.resolve();
		return Effect.sync(() => {
			cancelled = true;
		});
	});
	const fiber = Effect.runFork(
		user.pipe(
			Effect.provide(
				layerWithTokenProvider(token, {
					fetch: async () => {
						sends++;
						return Response.json({});
					},
				}),
			),
		),
	);
	await started.promise;
	await Effect.runPromise(Fiber.interrupt(fiber));
	expect(cancelled).toBe(true);
	expect(sends).toBe(0);
});

test('actions accept an injected transport and token provider without runner variables', async () => {
	const httpClient = HttpClient.make((request) => {
		expect(request.url).toBe('https://api.github.com/user');
		expect(request.headers.authorization).toBe('Bearer custom');
		return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json({ login: 'worker' })));
	});
	const empty = ConfigProvider.layer(ConfigProvider.fromUnknown({}));
	const response = await Effect.runPromise(
		user.pipe(
			Effect.provide(
				actionsLayer({ httpClient, token: Effect.succeed('custom') }).pipe(Layer.provide(empty)),
			),
		),
	);
	expect(response.data.login).toBe('worker');
	expect((await Effect.runPromise(Effect.flip(makeActionsClient().pipe(Effect.provide(empty)))))._tag).toBe(
		'ConfigError',
	);
});

test('app JWTs rotate before expiry and installation URLs reject missing slugs and invalid origins', async () => {
	const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	const headers: Array<string | null> = [];
	const clientOptions = {
		fetch: async (_url: string, init: RequestInit) => {
			headers.push(new Headers(init.headers).get('authorization'));
			return Response.json(headers.length === 1 ? null : { slug: 'fixture' });
		},
	};
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* makeApp({
				appId: 7,
				privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
				clientOptions,
			});
			expect((yield* Effect.flip(app.installationUrl())).message).toContain('slug');
			yield* TestClock.adjust('1 minute');
			expect(yield* app.installationUrl()).toBe('https://github.com/apps/fixture/installations/new');
			expect(headers[1]).toBe(headers[0]);
			yield* TestClock.adjust('7 minutes');
			yield* app.installationUrl();
			expect(headers[2]).not.toBe(headers[0]);
			const invalid = yield* makeApp({ jwt: Effect.succeed('jwt'), webBaseUrl: 'invalid', clientOptions });
			expect((yield* Effect.flip(invalid.installationUrl())).message).toContain('URL');
			expect(
				(yield* Effect.flip(app.clientForWebhook({ payload: { installation: { id: -1 } } }))).message,
			).toContain('webhook');
		}).pipe(Effect.provide(TestClock.layer())),
	);
});
