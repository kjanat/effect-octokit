import { expect, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { Effect, Fiber, Latch, Redacted } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';
import { InstallationTokenStore, makeApp } from '../../src/app.ts';
import { makeETagCache } from '../../src/etag.ts';
import { GitHubError } from '../../src/index.ts';
import { byId, exact, fixture, scope } from './installation-fixture.ts';

test.each(['strict', 'permissive'] as const)(
	'an observed %s mint cannot inherit or alter another App’s cached grant',
	async (mode) => {
		const request = mode === 'strict' ? byId : scope;
		const { fetch, methods, store, make, records, reads, writes } = fixture([exact, exact]);
		const veto = new GitHubError({ message: 'Denied by receiving App' });
		await Effect.runPromise(
			Effect.gen(function* () {
				const original = yield* make();
				const observed = yield* makeApp({
					appId: 3,
					jwt: Effect.succeed('app-jwt'),
					clientOptions: { fetch, afterResponse: () => Effect.fail(veto) },
				});
				const first = yield* original.installationToken(5, request);
				const client = yield* observed.installation(5, request);
				expect(yield* Effect.flip(client.raw('GET /installation/repositories'))).toBe(veto);
				yield* observed.invalidateInstallationToken(5, request);
				expect(reads()).toBe(1);
				expect(writes()).toBe(1);
				expect(records.size).toBe(1);
				expect(Redacted.value(yield* original.installationToken(5, request))).toBe(Redacted.value(first));
				expect(methods).toEqual(['POST', 'POST']);
			}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
		);
	},
);

test('an unrepresentable mint status is a typed failure and a new lookup can succeed', async () => {
	const { fetch } = fixture([exact]);
	let fail = true;
	let observed = 0;
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch: (url, init) => (fail ? Promise.resolve(Response.error()) : fetch(url, init)),
					afterResponse: () =>
						Effect.sync(() => {
							observed++;
						}),
				},
			});
			const lookup = app.installationToken(5, byId);
			expect(yield* Effect.flip(lookup)).toBeInstanceOf(GitHubError);
			expect(observed).toBe(0);
			fail = false;
			yield* lookup;
			expect(observed).toBe(1);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each(['token', 'client', 'invalidate'] as const)(
	'a mint observer cannot reenter %s for its own key and strand waiters',
	async (action) => {
		const { fetch, methods } = fixture([exact, exact]);
		await Effect.runPromise(
			Effect.gen(function* () {
				const started = yield* Latch.make();
				const proceed = yield* Latch.make();
				let nested: Effect.Effect<void, GitHubError> = Effect.void;
				const app = yield* makeApp({
					jwt: Effect.succeed('app-jwt'),
					clientOptions: {
						fetch,
						afterResponse: () =>
							methods.length === 1
								? started.open.pipe(Effect.andThen(proceed.await), Effect.andThen(nested))
								: Effect.void,
					},
				});
				const client = yield* app.installation(5, byId);
				const lookup = app.installationToken(5, byId);
				nested =
					action === 'token'
						? Effect.asVoid(lookup)
						: action === 'client'
							? Effect.asVoid(client.raw('GET /installation/repositories'))
							: app.invalidateInstallationToken(5, byId);
				const one = yield* Effect.forkChild(Effect.flip(lookup));
				yield* started.await;
				const two = yield* Effect.forkChild(Effect.flip(lookup), { startImmediately: true });
				yield* proceed.open;
				for (const waiter of [one, two]) expect((yield* Fiber.join(waiter)).message).toContain('Recursive');
				expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
				expect(methods).toEqual(['POST', 'POST']);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
	2000,
);

test('an ETag lookup crossing expiry discards the old conditional request', async () => {
	const { fetch, methods } = fixture([{ ...exact, expires_at: '1970-01-01T00:01:01Z' }, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const started = yield* Latch.make();
			const proceed = yield* Latch.make();
			const keys: string[] = [];
			const writes: string[] = [];
			const etagCache = makeETagCache({
				get: (key) =>
					Effect.gen(function* () {
						keys.push(key);
						if (keys.length === 1) {
							yield* started.open;
							yield* proceed.await;
							return JSON.stringify({ key, headers: { etag: '"stale"' }, data: {} });
						}
						return undefined;
					}),
				set: (key) =>
					Effect.sync(() => {
						writes.push(key);
					}),
				remove: () => Effect.void,
			});
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					etagCache,
					fetch: async (url, init) => {
						const response = await fetch(url, init);
						if (init.method === 'GET') {
							expect(new Headers(init.headers).has('if-none-match')).toBe(false);
							response.headers.set('etag', '"new"');
						}
						return response;
					},
				},
			});
			const client = yield* app.installation(5, byId);
			const op = yield* Effect.forkChild(
				client.raw<{ authorization: string }>('GET /installation/repositories'),
			);
			yield* started.await;
			yield* TestClock.adjust(61000);
			yield* proceed.open;
			expect((yield* Fiber.join(op)).data.authorization).toBe('Bearer secret-installation-2');
			expect(methods).toEqual(['POST', 'POST', 'GET']);
			expect(keys).toHaveLength(2);
			expect(keys[0]).not.toBe(keys[1]);
			expect(writes).toEqual([keys[1]]);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each(['strict', 'permissive', 'app'] as const)(
	'SDK JWT refresh after App queue contention (%s)',
	async (mode) => {
		const { fetch, methods } = fixture([exact]);
		const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
			.privateKey.export({ format: 'pem', type: 'pkcs8' })
			.toString();
		await Effect.runPromise(
			Effect.gen(function* () {
				const refresh = yield* Latch.make();
				const headers: string[] = [];
				const dispatched: (string | null)[] = [];
				const app = yield* makeApp({
					appId: 5,
					privateKey,
					clientOptions: {
						fetch: (url, init) => {
							dispatched.push(new Headers(init.headers).get('authorization'));
							return fetch(url, init);
						},
						minRequestInterval: 300000,
						beforeRequest: (request) =>
							Effect.sync(() => {
								headers.push(request.headers.authorization);
								if (headers.length === 4) refresh.openUnsafe();
								return request;
							}),
					},
				});
				yield* app.client.raw('GET /app');
				yield* TestClock.adjust(300000);
				yield* app.client.raw('GET /app');
				const operation =
					mode === 'app'
						? Effect.asVoid(app.client.raw('GET /app'))
						: Effect.asVoid(app.installationToken(5, mode === 'strict' ? byId : scope));
				const pending = yield* Effect.forkChild(operation, { startImmediately: true });
				yield* TestClock.adjust(300000);
				expect(methods).toEqual(['GET', 'GET']);
				yield* refresh.await;
				yield* TestClock.adjust(300000);
				yield* Fiber.join(pending);
				expect(headers[2]).toBe(headers[0]);
				expect(headers[3]).not.toBe(headers[0]);
				expect(methods).toEqual(['GET', 'GET', mode === 'app' ? 'GET' : 'POST']);
				expect(dispatched).toEqual([headers[0], headers[1], headers[3]]);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
);

test('a strict mint refuses a second JWT that expires inside the hook', async () => {
	const { fetch, methods } = fixture([exact]);
	const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
		.privateKey.export({ format: 'pem', type: 'pkcs8' })
		.toString();
	await Effect.runPromise(
		Effect.gen(function* () {
			let calls = 0;
			const app = yield* makeApp({
				appId: 5,
				privateKey,
				clientOptions: {
					fetch,
					beforeRequest: (request) =>
						Effect.gen(function* () {
							calls++;
							yield* TestClock.adjust(540000);
							return request;
						}),
				},
			});
			expect((yield* Effect.flip(app.installationToken(5, byId))).message).toContain('JWT expired');
			expect(calls).toBe(2);
			expect(methods).toEqual([]);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('a store callback cannot invalidate the same key through another App', async () => {
	const { make, store, methods } = fixture([exact]);
	let nested: Effect.Effect<void, GitHubError> = Effect.void;
	const adapter = InstallationTokenStore.of({
		...store,
		get: (key) => nested.pipe(Effect.andThen(store.get(key))),
	});
	await Effect.runPromise(
		Effect.gen(function* () {
			const first = yield* make();
			const second = yield* make();
			nested = second.invalidateInstallationToken(5, { ...byId });
			const lookup = first.installationToken(5, byId);
			expect((yield* Effect.flip(lookup)).message).toContain('storage failed');
			expect(methods).toEqual([]);
			nested = Effect.void;
			yield* lookup;
			yield* second.installationToken(5, byId);
			expect(methods).toEqual(['POST']);
		}).pipe(Effect.provideService(InstallationTokenStore, adapter), Effect.provide(TestClock.layer())),
	);
}, 2000);

test('an observer can obtain a token for an independent installation', async () => {
	const { fetch, methods } = fixture([exact, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			let nested: Effect.Effect<void, GitHubError> = Effect.void;
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: { fetch, afterResponse: () => (methods.length === 1 ? nested : Effect.void) },
			});
			nested = Effect.asVoid(app.installationToken(6, byId));
			expect(Redacted.value(yield* app.installationToken(5, byId))).toBe('secret-installation-1');
			expect(Redacted.value(yield* app.installationToken(6, byId))).toBe('secret-installation-2');
			expect(methods).toEqual(['POST', 'POST']);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each([200.5, 65736])('a strict observer never receives a coerced status (%s)', async (status) => {
	let calls = 0;
	const httpClient = HttpClient.make((request) => {
		const response = HttpClientResponse.fromWeb(request, Response.json({}));
		return Effect.succeed(Object.defineProperty(response, 'status', { value: status }));
	});
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					httpClient,
					afterResponse: () =>
						Effect.sync(() => {
							calls++;
						}),
				},
			});
			expect((yield* Effect.flip(app.installationToken(5, byId))).message).toContain('metadata');
			expect(calls).toBe(0);
		}),
	);
});

test.each(['configured', 'hook'] as const)('a %s bearer has its own lifetime', async (mode) => {
	const { fetch, methods } = fixture([exact]);
	let calls = 0;
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch,
					headers: mode === 'configured' ? { authorization: 'Bearer custom' } : {},
					beforeRequest: (request) =>
						Effect.gen(function* () {
							if (request.method === 'POST') return request;
							calls++;
							yield* TestClock.adjust(3600000);
							return mode === 'hook'
								? HttpClientRequest.setHeader(request, 'authorization', 'Bearer custom')
								: request;
						}),
				},
			});
			const client = yield* app.installation(5, scope);
			const response = yield* client.raw('GET /installation/repositories');
			expect(response.data).toEqual({ authorization: 'Bearer custom' });
			expect(methods).toEqual(['POST', 'GET']);
			expect(calls).toBe(1);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('a pending mint survives pressure on the completed cache', async () => {
	const { fetch, store, methods } = fixture([]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const started = yield* Latch.make();
			const finish = yield* Latch.make();
			const app = yield* makeApp({
				appId: 3,
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch,
					afterResponse: () =>
						methods.length === 1 ? started.open.pipe(Effect.andThen(finish.await)) : Effect.void,
				},
			});
			const pending = yield* Effect.forkChild(app.installationToken(1));
			yield* started.await;
			for (let id = 2; id <= 1001; id++) yield* app.installationToken(id);
			const duplicate = yield* Effect.forkChild(app.installationToken(1), { startImmediately: true });
			yield* finish.open;
			expect(yield* Fiber.join(duplicate)).toBe(yield* Fiber.join(pending));
			expect(methods.length).toBe(1001);
			yield* app.installationToken(2);
			expect(methods.length).toBe(1002);
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});

test('an invalidated pending mint cannot replace a newer completed grant', async () => {
	const { fetch, methods } = fixture([exact, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const started = yield* Latch.make();
			const finish = yield* Latch.make();
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch,
					afterResponse: () =>
						methods.length === 1 ? started.open.pipe(Effect.andThen(finish.await)) : Effect.void,
				},
			});
			const lookup = app.installationToken(1, byId);
			const old = yield* Effect.forkChild(lookup);
			yield* started.await;
			yield* app.invalidateInstallationToken(1, byId);
			const current = yield* lookup;
			yield* finish.open;
			expect(yield* Fiber.join(old)).not.toBe(current);
			expect(yield* lookup).toBe(current);
			expect(methods.length).toBe(2);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});
