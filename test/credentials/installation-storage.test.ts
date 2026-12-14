import { expect, test } from 'bun:test';
import { generateKeyPairSync, verify } from 'node:crypto';
import { Data, Effect, Redacted } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';
import type { StoredInstallationToken } from '../../src/app.ts';
import { appJwt, InstallationTokenStore, importAppPrivateKey, makeApp } from '../../src/app.ts';

function fixture() {
	const records = new Map<string, StoredInstallationToken>();
	let requests = 0;
	let signatures = 0;
	const store = InstallationTokenStore.of({
		get: (key) => Effect.sync(() => records.get(key)),
		put: (key, value) =>
			Effect.sync(() => {
				records.set(key, structuredClone(value));
			}),
		delete: (key) =>
			Effect.sync(() => {
				records.delete(key);
			}),
	});
	const jwt = Effect.sync(() => {
		signatures++;
		return 'secret-jwt';
	});
	const fetch = async () =>
		Response.json({
			token: `secret-${++requests}`,
			expires_at: '1970-01-01T01:00:00Z',
		});
	const make = (appId?: number, baseUrl?: string, headers?: Record<string, string>) =>
		makeApp({ appId, jwt, clientOptions: { fetch, baseUrl, headers } });
	return { records, store, make, signatures: () => signatures };
}

test('the store reuses a token across clients, coalesces exchanges and honors deletion and expiry', async () => {
	const { make, store, records, signatures } = fixture();
	await Effect.runPromise(
		Effect.gen(function* () {
			const first = yield* make(3);
			const second = yield* make(3, 'https://api.github.com/');
			const scope = { repositories: ['private', 'other'], permissions: { issues: 'read', contents: 'read' } };
			const read = first.installationToken(5, scope);
			const pair = yield* Effect.all([read, read], { concurrency: 2 });
			expect(pair.map((token) => Redacted.value(token))).toEqual(['secret-1', 'secret-1']);
			expect([...records.keys()]).toEqual([
				'github:installation:v1:X-cYuH9mtOodY_Bb_i_N-A5lRwuDChFrHXIEpsiAhkg',
			]);
			expect([...records.values()][0].expiresAt).toBe(59 * 60_000);
			const lookup = second.installationToken(5, {
				repositories: ['other', 'private'],
				permissions: { contents: 'read', issues: 'read' },
			});
			expect(Redacted.value(yield* lookup)).toBe('secret-1');
			expect(signatures()).toBe(1);
			yield* first.invalidateInstallationToken(5, scope);
			expect(records.size).toBe(0);
			expect(Redacted.value(yield* lookup)).toBe('secret-2');
			yield* TestClock.adjust('59 minutes');
			expect(Redacted.value(yield* read)).toBe('secret-3');
			expect([...records.values()][0].token).toBe('secret-2');
			yield* TestClock.adjust('1 minute');
			expect((yield* Effect.flip(lookup)).message).toContain('expired');
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});

test('the store isolates host, App, installation and scope and bypasses ambiguous credentials', async () => {
	const { make, store, records } = fixture();
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make(1);
			yield* app.installationToken(1);
			yield* app.installationToken(2);
			yield* app.installationToken(1, { repository_ids: [1] });
			yield* app.installationToken(1, { permissions: { issues: 'write' } });
			yield* (yield* make(2)).installationToken(1);
			yield* (yield* make(1, 'https://enterprise.example/api/v3')).installationToken(1);
			expect(records.size).toBe(6);
			expect(Redacted.value(yield* (yield* make()).installationToken(1))).toBe('secret-7');
			expect(
				Redacted.value(
					yield* (yield* make(1, undefined, { Authorization: 'Bearer other' })).installationToken(1),
				),
			).toBe('secret-8');
			expect(records.size).toBe(6);
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});

test('invalid or failed storage operations fail without leaking the token or adapter error', async () => {
	const { make, store } = fixture();
	class AdapterFailed extends Data.TaggedError('AdapterFailed')<{ message: string }> {}
	const fail = () => Effect.fail(new AdapterFailed({ message: 'secret' }));
	const invalid = () => Effect.succeed({ token: 'secret', expiresAt: 'invalid' });
	for (const overrides of [{ get: fail }, { get: invalid }, { put: fail }, { delete: fail }]) {
		const app = await Effect.runPromise(
			make(1).pipe(Effect.provideService(InstallationTokenStore, { ...store, ...overrides })),
		);
		const failure = await Effect.runPromise(
			Effect.flip('delete' in overrides ? app.invalidateInstallationToken(1) : app.installationToken(1)).pipe(
				Effect.provide(TestClock.layer()),
			),
		);
		expect(failure.message).toBe('GitHub installation token storage failed');
		expect(String(failure)).not.toContain('secret');
		expect(failure.cause).toBeUndefined();
	}
});

test('RSA keys are reused within the isolate and pre-imported keys sign valid JWTs', async () => {
	const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
	const key = await Effect.runPromise(importAppPrivateKey(pem));
	expect(key.extractable).toBe(false);
	expect(await Effect.runPromise(importAppPrivateKey(Redacted.make(pem)))).toBe(key);
	const jwt = await Effect.runPromise(appJwt({ appId: 1, privateKey: key }));
	const [header, payload, signature] = Redacted.value(jwt).split('.');
	expect(
		verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, 'base64url')),
	).toBe(true);
	const incompatible = await crypto.subtle.importKey('raw', new Uint8Array(32), 'AES-GCM', false, [
		'encrypt',
	]);
	expect((await Effect.runPromise(Effect.flip(appJwt({ appId: 1, privateKey: incompatible }))))._tag).toBe(
		'GitHubError',
	);
});

test('invalidation waits for a shared write even after 1000 other concurrent lookups', async () => {
	const { make, store, records, signatures } = fixture();
	let pendingKey: string | undefined;
	const started = Promise.withResolvers<void>();
	const finish = Promise.withResolvers<void>();
	const app = await Effect.runPromise(
		make(1).pipe(
			Effect.provideService(InstallationTokenStore, {
				...store,
				get: (key) => {
					pendingKey ??= key;
					return key === pendingKey
						? store.get(key)
						: Effect.succeed({ token: 'cached', expiresAt: 3_600_000 });
				},
				put: (key, value) =>
					Effect.promise(async () => {
						started.resolve();
						await finish.promise;
						records.set(key, value);
					}),
			}),
		),
	);
	const request = Effect.runPromise(app.installationToken(1).pipe(Effect.provide(TestClock.layer())));
	await started.promise;
	await Effect.runPromise(
		Effect.forEach(
			Array.from({ length: 1000 }, (_, i) => i + 2),
			(id) => app.installationToken(id),
			{
				concurrency: 'unbounded',
				discard: true,
			},
		).pipe(Effect.provide(TestClock.layer())),
	);
	const duplicate = Effect.runPromise(app.installationToken(1).pipe(Effect.provide(TestClock.layer())));
	const invalidation = Effect.runPromise(app.invalidateInstallationToken(1));
	finish.resolve();
	const [first, second] = await Promise.all([request, duplicate, invalidation]);
	expect(signatures()).toBe(1);
	expect(second).toBe(first);
	expect(records.size).toBe(0);
});

test('injected HTTP clients keep installation credentials local even with the same App and host', async () => {
	const { store, records } = fixture();
	await Effect.runPromise(
		Effect.gen(function* () {
			for (const token of ['client-a', 'client-b']) {
				const httpClient = HttpClient.make((request) =>
					Effect.succeed(
						HttpClientResponse.fromWeb(request, Response.json({ token, expires_at: '1970-01-01T01:00:00Z' })),
					),
				);
				const app = yield* makeApp({
					appId: 1,
					jwt: Effect.succeed('signed'),
					clientOptions: { httpClient },
				});
				expect(Redacted.value(yield* app.installationToken(1))).toBe(token);
			}
			expect(records.size).toBe(0);
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});

test.each(['normal', 'interrupted'])('invalidation waits for writes (%s lookup)', async (mode) => {
	const { make, store, records, signatures } = fixture();
	const started = Promise.withResolvers<void>();
	const finish = Promise.withResolvers<void>();
	let writeAborted = false;
	const shared = InstallationTokenStore.of({
		...store,
		put: (key, value) =>
			Effect.promise(async (signal) => {
				started.resolve();
				await finish.promise;
				writeAborted = signal.aborted;
				records.set(key, value);
			}),
	});
	const create = () => Effect.runPromise(make(1).pipe(Effect.provideService(InstallationTokenStore, shared)));
	const first = await create();
	const second = await create();
	const lookup = () => Effect.runPromise(first.installationToken(1).pipe(Effect.provide(TestClock.layer())));
	const controller = new AbortController();
	const pending = Effect.runPromiseExit(first.installationToken(1).pipe(Effect.provide(TestClock.layer())), {
		signal: controller.signal,
	});
	await started.promise;
	const invalidation = Effect.runPromise(second.invalidateInstallationToken(1));
	try {
		if (mode === 'interrupted') controller.abort();
		await Effect.runPromise(second.invalidateInstallationToken(2));
	} finally {
		finish.resolve();
	}
	const [exit] = await Promise.all([pending, invalidation]);
	expect(exit._tag).toBe(mode === 'interrupted' ? 'Failure' : 'Success');
	expect(writeAborted).toBe(false);
	expect(records.size).toBe(0);
	await lookup();
	expect(signatures()).toBe(2);
});

test('interrupted deletion holds the shared lock until the adapter settles', async () => {
	const { make, store, records, signatures } = fixture();
	const started = Promise.withResolvers<void>();
	const finish = Promise.withResolvers<void>();
	let aborted = false;
	const shared = InstallationTokenStore.of({
		...store,
		delete: (key) =>
			Effect.promise(async (signal) => {
				started.resolve();
				await finish.promise;
				aborted = signal.aborted;
				records.delete(key);
			}),
	});
	const create = () => Effect.runPromise(make(1).pipe(Effect.provideService(InstallationTokenStore, shared)));
	const first = await create();
	const second = await create();
	const lookup = () => Effect.runPromise(second.installationToken(1).pipe(Effect.provide(TestClock.layer())));
	await lookup();
	const controller = new AbortController();
	const pending = Effect.runPromiseExit(first.invalidateInstallationToken(1), { signal: controller.signal });
	await started.promise;
	controller.abort();
	const next = lookup();
	await Bun.sleep(0);
	finish.resolve();
	const [exit] = await Promise.all([pending, next]);
	expect(exit._tag).toBe('Failure');
	expect(aborted).toBe(false);
	expect(signatures()).toBe(2);
	expect(records.size).toBe(1);
});
