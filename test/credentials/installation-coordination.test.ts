import { expect, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { Clock, Effect, Fiber, Latch, Redacted } from 'effect';
import { TestClock } from 'effect/testing';
import type { GitHubApp } from '../../src/app.ts';
import { InstallationTokenStore, makeApp } from '../../src/app.ts';
import { byId, exact, fixture } from './installation-fixture.ts';

test('a stale JWT leaves the turn available for its replacement and spaces actual starts', async () => {
	const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
		.privateKey.export({ format: 'pem', type: 'pkcs8' })
		.toString();
	await Effect.runPromise(
		Effect.gen(function* () {
			const clock = yield* Clock.Clock;
			const starts: number[] = [];
			const bearers: (string | null)[] = [];
			const app = yield* makeApp({
				appId: 5,
				privateKey,
				clientOptions: {
					minRequestInterval: 600_000,
					fetch: async (_, init) => {
						starts.push(clock.currentTimeMillisUnsafe());
						bearers.push(new Headers(init.headers).get('authorization'));
						return Response.json({});
					},
				},
			});
			const call = app.client.raw('GET /app');
			yield* call;
			for (const count of [1, 2]) {
				const pending = yield* Effect.forkChild(call, { startImmediately: true });
				yield* TestClock.adjust(599_999);
				expect(starts).toHaveLength(count);
				yield* TestClock.adjust(1);
				yield* Fiber.join(pending);
			}
			expect(starts).toEqual([0, 600_000, 1_200_000]);
			expect(new Set(bearers).size).toBe(3);
			for (const [index, bearer] of bearers.entries()) {
				const claims = JSON.parse(Buffer.from(bearer?.split('.')[1] ?? '', 'base64url').toString());
				expect(claims.exp * 1000).toBeGreaterThan(starts[index]);
			}
		}).pipe(Effect.provide(TestClock.layer())),
	);
}, 3000);

test('lookups during and after a shared delete join one short-lived replacement mint', async () => {
	const short = { ...exact, expires_at: '1970-01-01T00:00:30Z' };
	const { store, fetch, methods, writes } = fixture([exact, short, short]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const deleting = yield* Latch.make();
			const finishDelete = yield* Latch.make();
			const minting = yield* Latch.make();
			const finishMint = Promise.withResolvers<void>();
			const app = yield* makeApp({
				appId: 3,
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch: async (url, init) => {
						if (methods.length === 1) {
							minting.openUnsafe();
							await finishMint.promise;
						}
						return fetch(url, init);
					},
				},
			}).pipe(
				Effect.provideService(InstallationTokenStore, {
					...store,
					delete: (key) =>
						deleting.open.pipe(Effect.andThen(finishDelete.await), Effect.andThen(store.delete(key))),
				}),
			);
			const lookup = app.installationToken(5, byId);
			yield* lookup;
			const deletion = yield* Effect.forkChild(app.invalidateInstallationToken(5, byId));
			yield* deleting.await;
			const first = yield* Effect.forkChild(lookup, { startImmediately: true });
			yield* finishDelete.open;
			yield* Fiber.join(deletion);
			yield* minting.await;
			const second = yield* Effect.forkChild(app.installationToken(5, { ...byId }), {
				startImmediately: true,
			});
			finishMint.resolve();
			expect(Redacted.value(yield* Fiber.join(first))).toBe('secret-installation-2');
			expect(Redacted.value(yield* Fiber.join(second))).toBe('secret-installation-2');
			expect(methods).toEqual(['POST', 'POST']);
			expect(writes()).toBe(1);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each([2, 3])(
	'rejects a cycle across %i independently started observers and recovers',
	async (size) => {
		const { fetch, methods } = fixture(Array.from({ length: size * 2 }, () => exact));
		await Effect.runPromise(
			Effect.gen(function* () {
				const ready = yield* Latch.make();
				let count = 0;
				const app: GitHubApp = yield* makeApp({
					jwt: Effect.succeed('app-jwt'),
					clientOptions: {
						fetch,
						afterResponse: ({ request }) =>
							Effect.gen(function* () {
								if (++count > size) return;
								if (count === size) yield* ready.open;
								yield* ready.await;
								const id = Number(request.url.split('/').at(-2));
								yield* app.installationToken((id % size) + 1, byId);
							}),
					},
				});
				const ids = Array.from({ length: size }, (_, i) => i + 1);
				const errors = yield* Effect.forEach(ids, (id) => Effect.flip(app.installationToken(id, byId)), {
					concurrency: 'unbounded',
				});
				for (const error of errors) expect(error.message).toContain('Recursive');
				for (const id of ids) yield* app.installationToken(id, byId);
				expect(methods.length).toBe(size * 2);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
	2000,
);

test('cancelling one wait removes its dependency while an independent waiter continues', async () => {
	const { fetch, methods } = fixture([exact, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const secondStarted = yield* Latch.make();
			const cancelled = yield* Latch.make();
			const firstCanFinish = yield* Latch.make();
			const app: GitHubApp = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch,
					afterResponse: ({ request }) =>
						Effect.gen(function* () {
							if (request.url.endsWith('/1/access_tokens')) {
								const child = yield* Effect.forkChild(app.installationToken(2, byId), {
									startImmediately: true,
								});
								yield* Fiber.interrupt(child);
								yield* cancelled.open;
								yield* firstCanFinish.await;
							} else {
								yield* secondStarted.open;
								yield* cancelled.await;
								const reverse = yield* Effect.forkChild(app.installationToken(1, byId), {
									startImmediately: true,
								});
								yield* firstCanFinish.open;
								yield* Fiber.join(reverse);
							}
						}),
				},
			});
			const independent = yield* Effect.forkChild(app.installationToken(2, byId));
			yield* secondStarted.await;
			yield* app.installationToken(1, byId);
			yield* Fiber.join(independent);
			expect(methods).toEqual(['POST', 'POST']);
		}).pipe(Effect.provide(TestClock.layer())),
	);
}, 2000);

test('shared adapter callbacks through two Apps cannot deadlock the store locks', async () => {
	const { make, store } = fixture([]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const firstEntered = yield* Latch.make();
			const ready = yield* Latch.make();
			let deletes = 0;
			const adapter = InstallationTokenStore.of({
				...store,
				delete: (key) =>
					Effect.gen(function* () {
						const index = ++deletes;
						if (index === 1) {
							yield* firstEntered.open;
							yield* ready.await;
							yield* second.invalidateInstallationToken(2, byId);
						} else if (index === 2) {
							yield* ready.open;
							yield* first.invalidateInstallationToken(1, byId);
						}
						yield* store.delete(key);
					}),
			});
			const create = make().pipe(Effect.provideService(InstallationTokenStore, adapter));
			const first: GitHubApp = yield* create;
			const second: GitHubApp = yield* create;
			const operations = [
				first.invalidateInstallationToken(1, byId),
				second.invalidateInstallationToken(2, byId),
			];
			const pending = yield* Effect.forkChild(Effect.result(operations[0]));
			yield* firstEntered.await;
			const results = [yield* Effect.result(operations[1]), yield* Fiber.join(pending)];
			expect(results.filter((result) => result._tag === 'Failure')).toHaveLength(1);
			yield* Effect.all(operations);
			expect(deletes).toBe(5);
		}),
	);
}, 2000);

test.each(['replacement', 'detached child'] as const)(
	'a completed token is independent of waits from a %s',
	async (mode) => {
		const { fetch, methods } = fixture([exact, exact, exact]);
		await Effect.runPromise(
			Effect.gen(function* () {
				const bStarted = yield* Latch.make();
				const aWaiting = yield* Latch.make();
				const allowReverse = yield* Latch.make();
				let firstA = true;
				const app: GitHubApp = yield* makeApp({
					jwt: Effect.succeed('app-jwt'),
					clientOptions: {
						fetch,
						afterResponse: ({ request }) =>
							Effect.gen(function* () {
								if (request.url.endsWith('/2/access_tokens')) {
									yield* bStarted.open;
									yield* allowReverse.await;
									yield* app.installationToken(1, byId);
								} else if (firstA) {
									firstA = false;
									const child = yield* Effect.forkDetach(app.installationToken(2, byId), {
										startImmediately: true,
									});
									yield* aWaiting.open;
									if (mode === 'replacement') yield* Fiber.join(child);
								}
							}),
					},
				});
				const a = app.installationToken(1, byId);
				const b = yield* Effect.forkChild(app.installationToken(2, byId));
				yield* bStarted.await;
				const pending = yield* Effect.forkChild(a);
				yield* aWaiting.await;
				if (mode === 'replacement') yield* app.invalidateInstallationToken(1, byId);
				else yield* Fiber.join(pending);
				const current = yield* a;
				yield* allowReverse.open;
				yield* Fiber.join(b);
				yield* Fiber.join(pending);
				expect(yield* a).toBe(current);
				expect(methods.length).toBe(mode === 'replacement' ? 3 : 2);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
	2000,
);

test('existing waiters still detect a cycle through a retired lookup', async () => {
	const { fetch } = fixture([exact, exact, exact, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const bStarted = yield* Latch.make();
			const aJoinedB = yield* Latch.make();
			const cJoinedA = yield* Latch.make();
			const finishCycle = yield* Latch.make();
			let replacement = false;
			const app: GitHubApp = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch,
					afterResponse: ({ request }) =>
						Effect.gen(function* () {
							const id = Number(request.url.split('/').at(-2));
							if (id === 2) {
								yield* bStarted.open;
								yield* finishCycle.await;
								yield* app.installationToken(3, byId);
								return;
							}
							if (replacement) return;
							const pending = yield* Effect.forkChild(app.installationToken(id === 1 ? 2 : 1, byId), {
								startImmediately: true,
							});
							yield* (id === 1 ? aJoinedB : cJoinedA).open;
							yield* Fiber.join(pending);
						}),
				},
			});
			const start = (id: number) => Effect.forkChild(Effect.flip(app.installationToken(id, byId)));
			const b = yield* start(2);
			yield* bStarted.await;
			const a = yield* start(1);
			yield* aJoinedB.await;
			const c = yield* start(3);
			yield* cJoinedA.await;
			yield* app.invalidateInstallationToken(1, byId);
			replacement = true;
			const fresh = yield* app.installationToken(1, byId);
			yield* finishCycle.open;
			for (const op of [a, b, c]) expect((yield* Fiber.join(op)).message).toContain('Recursive');
			expect(yield* app.installationToken(1, byId)).toBe(fresh);
		}).pipe(Effect.provide(TestClock.layer())),
	);
}, 2000);
