import { expect, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { Clock, Context, Effect, Fiber, Latch, Redacted } from 'effect';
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

test.each(['cancel', 'invalidate'] as const)(
	'%s detaches A while its uninterruptible hook still waits on B',
	async (mode) => {
		const { fetch, methods } = fixture([exact, exact, exact]);
		await Effect.runPromise(
			Effect.gen(function* () {
				const bStarted = yield* Latch.make();
				const proceed = yield* Latch.make();
				const waiting = yield* Latch.make();
				let first = true;
				const app: GitHubApp = yield* makeApp({
					jwt: Effect.succeed('app-jwt'),
					clientOptions: {
						fetch,
						afterResponse: ({ request }) =>
							Effect.gen(function* () {
								if (request.url.endsWith('/2/access_tokens')) {
									yield* bStarted.open;
									yield* proceed.await;
									if (mode === 'invalidate') yield* app.invalidateInstallationToken(1, byId);
									expect(Redacted.value(yield* app.installationToken(1, byId))).toBe('secret-installation-3');
								} else if (first) {
									first = false;
									yield* Effect.uninterruptible(
										waiting.open.pipe(Effect.andThen(app.installationToken(2, byId))),
									);
								}
							}),
					},
				});
				const a = app.installationToken(1, byId);
				const b = yield* Effect.forkChild(app.installationToken(2, byId));
				yield* bStarted.await;
				const old = yield* Effect.forkChild(a);
				yield* waiting.await;
				if (mode === 'cancel') yield* Effect.forkChild(Fiber.interrupt(old), { startImmediately: true });
				yield* proceed.open;
				yield* Fiber.join(b);
				if (mode === 'cancel') expect((yield* Fiber.await(old))._tag).toBe('Failure');
				else expect(Redacted.value(yield* Fiber.join(old))).toBe('secret-installation-2');
				expect(Redacted.value(yield* a)).toBe('secret-installation-3');
				expect(methods).toHaveLength(3);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
	2000,
);

test.each(['alone', 'contended', 'cancelled', 'long interval', 'permit held'] as const)(
	'JWT refresh runs outside admission before the next start (%s)',
	async (scenario) => {
		const interval = scenario === 'long interval' ? 1_200_000 : 300_000;
		const turn = interval === 300_000 ? 600_000 : interval;
		const contended = scenario === 'contended' || scenario === 'cancelled';
		const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
			.privateKey.export({ format: 'pem', type: 'pkcs8' })
			.toString();
		await Effect.runPromise(
			Effect.gen(function* () {
				const clock = yield* Clock.Clock;
				const starts: [string, number][] = [];
				const hooks: number[] = [];
				const refreshing = yield* Latch.make();
				const app = yield* makeApp({
					appId: 5,
					privateKey,
					clientOptions: {
						minRequestInterval: interval,
						beforeRequest: (request) =>
							Effect.gen(function* () {
								if (request.url.endsWith('/pending')) {
									hooks.push(yield* Clock.currentTimeMillis);
									if (hooks.length === 2) {
										yield* refreshing.open;
										yield* Effect.sleep(60_000);
									}
								}
								return request;
							}),
						fetch: async (url) => {
							const path = new URL(url).pathname;
							if (path !== '/app') starts.push([path, clock.currentTimeMillisUnsafe()]);
							return Response.json({});
						},
					},
				});
				yield* app.client.raw('GET /app');
				if (turn !== interval) {
					yield* TestClock.adjust(interval);
					yield* app.client.raw('GET /app');
				}
				// A caller-supplied bearer can hold the minute-ten turn even
				// though the queued SDK bearer expires at minute nine.
				const holder =
					scenario === 'permit held'
						? yield* Effect.forkChild(
								app.client.raw('GET /holder', { headers: { authorization: 'Bearer supplied' } }),
								{ startImmediately: true },
							)
						: undefined;
				const pending = yield* Effect.forkChild(app.client.raw('GET /pending'), { startImmediately: true });
				if (holder) {
					yield* TestClock.adjust(interval);
					yield* Fiber.join(holder);
					expect(starts.shift()).toEqual(['/holder', turn]);
					expect(hooks).toEqual([turn - interval]);
				}
				const projected = holder ? turn + interval : turn;
				yield* TestClock.adjust(interval - 60_000);
				yield* refreshing.await;
				expect(hooks).toEqual([turn - interval, projected - 60_000]);
				const other = contended
					? yield* Effect.forkChild(app.client.raw('GET /other'), { startImmediately: true })
					: undefined;
				if (scenario === 'cancelled') yield* Fiber.interrupt(pending);
				yield* TestClock.adjust(60_000);
				if (other) {
					yield* Fiber.join(other);
					expect(starts).toEqual([['/other', turn]]);
					yield* TestClock.adjust(interval);
				}
				if (scenario === 'cancelled') {
					expect(starts).toEqual([['/other', turn]]);
				} else {
					yield* Fiber.join(pending);
					expect(starts).toEqual(
						contended
							? [
									['/other', turn],
									['/pending', turn + interval],
								]
							: [['/pending', projected]],
					);
				}
				expect(hooks).toHaveLength(2);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
	2500,
);

test('a short-lived installation replacement gets its full lifetime at admission', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const clock = yield* Clock.Clock;
			const mints: number[] = [];
			const starts: number[] = [];
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					minRequestInterval: 300_000,
					fetch: async (url, init) => {
						const now = clock.currentTimeMillisUnsafe();
						if (url.endsWith('/access_tokens')) {
							mints.push(now);
							const lifetime = mints.length === 1 ? 420_000 : 30_000;
							return Response.json({
								...exact,
								token: `grant-${mints.length}`,
								expires_at: new Date(now + lifetime).toISOString(),
							});
						}
						starts.push(now);
						return Response.json({ authorization: new Headers(init.headers).get('authorization') });
					},
				},
			});
			yield* app.installationToken(1, byId);
			yield* TestClock.adjust(300_000);
			const client = yield* app.installation(1, byId);
			const call = client.raw<{ authorization: string }>('GET /installation/repositories');
			yield* call;
			const next = yield* Effect.forkChild(call, { startImmediately: true });
			yield* TestClock.adjust(300_000);
			expect((yield* Fiber.join(next)).data.authorization).toBe('Bearer grant-2');
			expect(mints).toEqual([0, 600_000]);
			expect(starts).toEqual([300_000, 600_000]);
		}).pipe(Effect.provide(TestClock.layer())),
	);
}, 2000);

test('the last caller still waits on an interrupted worker until its hook exits', async () => {
	const { fetch } = fixture([exact, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const entered = yield* Latch.make();
			const reverse = yield* Latch.make();
			let failure: string | undefined;
			const app: GitHubApp = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch,
					afterResponse: ({ request }) =>
						Effect.gen(function* () {
							if (request.url.endsWith('/1/access_tokens')) {
								const child = yield* Effect.forkChild(app.installationToken(2, byId));
								yield* entered.await;
								const shutdown = yield* Effect.forkChild(Fiber.interrupt(child), { startImmediately: true });
								yield* reverse.open;
								yield* Fiber.join(shutdown);
							} else {
								yield* Effect.uninterruptible(
									Effect.gen(function* () {
										yield* entered.open;
										yield* reverse.await;
										const nested = yield* Effect.result(app.installationToken(1, byId));
										if (nested._tag === 'Failure') failure = nested.failure.message;
									}),
								);
							}
						}),
				},
			});
			yield* app.installationToken(1, byId);
			expect(failure).toContain('Recursive');
		}).pipe(Effect.provide(TestClock.layer())),
	);
}, 2000);

test.each(['local lookup', 'local invalidation', 'store lookup'] as const)(
	'child cleanup cannot reenter the pending owner during %s',
	async (mode) => {
		const grant = { ...exact, expires_at: '2099-01-01T00:00:00Z' };
		const { fetch, methods, store } = fixture([grant, grant]);
		await Effect.runPromise(
			Effect.gen(function* () {
				let failure: string | undefined;
				const startChild = Effect.fnUntraced(function* () {
					const cleanup = Effect.gen(function* () {
						const nested =
							mode === 'local invalidation'
								? app.invalidateInstallationToken(1, byId)
								: Effect.asVoid(app.installationToken(1, byId));
						const result = yield* Effect.result(nested);
						if (result._tag === 'Failure') failure = result.failure.message;
					});
					// Return with a live child. The worker must interrupt and drain
					// this child before the lookup can complete.
					yield* Effect.forkChild(Effect.never.pipe(Effect.onInterrupt(() => cleanup)), {
						startImmediately: true,
					});
				});
				const app: GitHubApp = yield* mode === 'store lookup'
					? makeApp({ appId: 5, jwt: Effect.succeed('app-jwt'), clientOptions: { fetch } }).pipe(
							Effect.provideService(InstallationTokenStore, {
								...store,
								get: (key) => startChild().pipe(Effect.andThen(store.get(key))),
							}),
						)
					: makeApp({
							jwt: Effect.succeed('app-jwt'),
							clientOptions: { fetch, afterResponse: () => startChild() },
						});
				const lookup = app.installationToken(1, byId);
				yield* lookup;
				expect(failure).toContain('Recursive');
				yield* lookup;
				expect(methods).toEqual(['POST']);
			}),
		);
	},
	2000,
);

test('credential lookups inherit App context with caller overrides taking precedence', async () => {
	const signingProfile = Context.Reference<string>('test/credential-signing-profile', {
		defaultValue: () => 'default',
	});
	const { fetch, requests } = fixture([exact, exact, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* makeApp({
				jwt: signingProfile,
				clientOptions: { fetch },
			}).pipe(Effect.provideService(signingProfile, 'construction'));
			yield* app.installationToken(1, byId);
			yield* app.installationToken(2, byId).pipe(Effect.provideService(signingProfile, 'caller'));
			yield* app.installationToken(3, byId);
			expect(requests.map(({ authorization }) => authorization)).toEqual([
				'Bearer construction',
				'Bearer caller',
				'Bearer construction',
			]);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});
