import { expect, test } from 'bun:test';
import { Context, Effect, Fiber, Latch, Redacted } from 'effect';
import { TestClock } from 'effect/testing';
import { InstallationTokenStore, makeApp } from '../../src/app.ts';
import { byId, exact, fixture } from './installation-fixture.ts';

test('shared invalidation uses the same namespace as reads and writes', async () => {
	const namespace = Context.Reference<string>('test/installation-namespace', {
		defaultValue: () => 'default',
	});
	const { make, methods, records, store } = fixture([exact, exact, exact, exact]);
	const operations: string[] = [];
	const storageKey = (operation: string, key: string) =>
		Effect.map(namespace, (value) => {
			operations.push(`${operation} ${value}`);
			return `${value}/${key}`;
		});
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make().pipe(
				Effect.provideService(InstallationTokenStore, {
					get: (key) => Effect.flatMap(storageKey('get', key), store.get),
					put: (key, value) => Effect.flatMap(storageKey('put', key), (id) => store.put(id, value)),
					delete: (key) => Effect.flatMap(storageKey('delete', key), store.delete),
				}),
				Effect.provideService(namespace, 'app'),
			);
			const cycle = Effect.gen(function* () {
				const lookup = app.installationToken(1, byId);
				const initial = yield* lookup;
				yield* app.invalidateInstallationToken(1, byId);
				const replacement = yield* lookup;
				expect(Redacted.value(initial) === Redacted.value(replacement)).toBe(false);
			});
			yield* cycle;
			yield* cycle.pipe(Effect.provideService(namespace, 'caller'));
			expect(operations).toEqual(
				['app', 'caller'].flatMap((name) =>
					['get', 'put', 'delete', 'get', 'put'].map((op) => `${op} ${name}`),
				),
			);
			expect(methods).toHaveLength(4);
			expect(records.size).toBe(2);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('direct App requests and installation mints use the same signing context', async () => {
	const profile = Context.Reference<string>('test/direct-signing-profile', { defaultValue: () => 'default' });
	const seen: string[] = [];
	const { fetch } = fixture([exact, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* makeApp({
				jwt: Effect.tap(profile, (name) => Effect.sync(() => seen.push(name))),
				clientOptions: { fetch },
			}).pipe(Effect.provideService(profile, 'app'));
			const pair = (id: number) =>
				app.client.raw('GET /app').pipe(Effect.andThen(app.installationToken(id, byId)));
			yield* pair(1);
			yield* pair(2).pipe(Effect.provideService(profile, 'caller'));
			expect(seen).toEqual(['app', 'app', 'caller', 'caller']);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each(['local mint', 'shared mint', 'shared hit'] as const)(
	'child cleanup crossing the deadline rejects every waiter on a %s',
	async (mode) => {
		const expires_at = mode === 'shared hit' ? '1970-01-01T00:01:30Z' : '1970-01-01T00:00:30Z';
		const { fetch, make, methods, store } = fixture([{ ...exact, expires_at }, exact]);
		await Effect.runPromise(
			Effect.gen(function* () {
				const stopping = yield* Latch.make();
				let delayed = false;
				const startChild = Effect.fnUntraced(function* () {
					if (delayed) return;
					delayed = true;
					yield* Effect.forkChild(
						Effect.never.pipe(
							Effect.onInterrupt(() => stopping.open.pipe(Effect.andThen(Effect.sleep(31_000)))),
						),
						{ startImmediately: true },
					);
				});
				if (mode === 'shared hit') {
					const seed = yield* make().pipe(Effect.provideService(InstallationTokenStore, store));
					yield* seed.installationToken(1, byId);
				}
				const app = yield* mode === 'local mint'
					? makeApp({
							jwt: Effect.succeed('app-jwt'),
							clientOptions: { fetch, afterResponse: () => startChild() },
						})
					: make().pipe(
							Effect.provideService(InstallationTokenStore, {
								...store,
								get: (key) => startChild().pipe(Effect.andThen(store.get(key))),
							}),
						);
				const lookup = app.installationToken(1, byId);
				const first = yield* Effect.forkChild(Effect.result(lookup));
				yield* stopping.await;
				const second = yield* Effect.forkChild(Effect.result(lookup), { startImmediately: true });
				yield* TestClock.adjust(31_000);
				for (const waiter of [first, second]) {
					const result = yield* Fiber.join(waiter);
					expect(result._tag).toBe('Failure');
					if (result._tag === 'Failure')
						expect(result.failure.message).toContain('expired installation token');
				}
				expect(methods).toEqual(['POST']);
				expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
				expect(methods).toEqual(['POST', 'POST']);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
	2000,
);
