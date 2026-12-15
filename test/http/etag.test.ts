import { expect, test } from 'bun:test';
import { Effect, Stream } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';
import { makeETagCache, makeInMemoryETagCache } from '../../src/etag.ts';
import { makeGitHub } from '../../src/index.ts';

const run = Effect.runPromise;
const etag = 'W/"abc"';
const modified = () => Response.json({ id: 1 }, { headers: { etag } });
const unchanged = (headers?: Record<string, string>) => new Response(null, { status: 304, headers });
const validator = (init: RequestInit) => new Headers(init.headers).get('if-none-match');

test('revalidation preserves data and page links, refreshes headers and isolates callers from mutations', async () => {
	const statuses: number[] = [];
	const calls: (string | null)[] = [];
	const github = await run(
		makeGitHub({
			etagCache: makeInMemoryETagCache(),
			fetch: async (url, init) => {
				calls.push(validator(init));
				if (url.endsWith('page=2')) return Response.json([{ id: 2 }]);
				if (validator(init)) return unchanged({ 'x-ratelimit-remaining': '99' });
				return Response.json([{ id: 1 }], {
					headers: { etag, link: '<?page=2>; rel="next"', 'x-ratelimit-remaining': '100' },
				});
			},
			afterResponse: ({ status }) =>
				Effect.sync(() => {
					statuses.push(status);
				}),
		}),
	);
	const first = await run(github.raw<{ id: number }[]>('GET /users'));
	first.data[0].id = 999;
	const second = await run(github.raw('GET /users'));
	expect(second.data).toEqual([{ id: 1 }]);
	expect(second.status).toBe(200);
	expect(second.headers['x-ratelimit-remaining']).toBe('99');
	expect<unknown>(await run(Stream.runCollect(github.items('GET /users')))).toEqual([{ id: 1 }, { id: 2 }]);
	expect(calls).toEqual([null, etag, etag, null]);
	expect(statuses).toEqual([200, 304, 304, 200]);
});

test('the opaque key includes the effective token, headers, host, query and version', async () => {
	const keys = new Map<string, string>();
	const cache = makeETagCache({
		get: (key) => Effect.sync(() => keys.get(key)),
		set: (key, value) =>
			Effect.sync(() => {
				keys.set(key, value);
			}),
		remove: (key) =>
			Effect.sync(() => {
				keys.delete(key);
			}),
	});
	const calls: (string | null)[] = [];
	let token = 'secret';
	let tenant = 'private';
	const options = {
		etagCache: cache,
		apiVersion: '2026-03-10',
		userAgent: 'effect-github',
		token: Effect.sync(() => token),
		beforeRequest: (request: HttpClientRequest.HttpClientRequest) =>
			Effect.succeed(HttpClientRequest.setHeader(request, 'x-tenant', tenant)),
		fetch: async (_url: string, init: RequestInit) => {
			calls.push(validator(init));
			return validator(init) ? unchanged() : modified();
		},
	};
	const github = await run(makeGitHub(options));
	await run(github.raw('GET /user'));
	expect([...keys.keys()]).toEqual(['etag:NGdHwbkZJ6_Fh8KjNbSsoinjbsw2esDKSBrdQrv1nDs']);
	token = 'other';
	await run(github.raw('GET /user'));
	tenant = 'second';
	await run(github.raw('GET /user'));
	await run(github.raw('GET /user', { page: 2 }));
	await run(github.raw('GET /user', { headers: { accept: 'text/plain' } }));
	for (const overrides of [{ apiVersion: 'other' }, { baseUrl: 'https://example.com/api/v3' }, {}]) {
		await run((await run(makeGitHub({ ...options, ...overrides }))).raw('GET /user'));
	}
	expect(calls).toEqual([null, null, null, null, null, null, null, etag]);
	expect(keys.size).toBe(7);
	for (const key of keys.keys()) expect(key).toMatch(/^etag:[\w-]{43}$/);
});

test('explicit conditions, ranges, no-store requests, injected clients, streams and writes bypass the cache', async () => {
	const calls: (string | null)[] = [];
	const etagCache = makeInMemoryETagCache();
	const github = await run(
		makeGitHub({
			etagCache,
			fetch: async (_, init) => {
				calls.push(validator(init));
				return validator(init) === '"manual"' ? unchanged() : modified();
			},
		}),
	);
	await run(github.raw('GET /user'));
	expect(
		(await run(Effect.flip(github.raw('GET /user', { headers: { 'if-none-match': '"manual"' } })))).status,
	).toBe(304);
	for (const headers of [
		{ 'if-modified-since': 'yesterday' },
		{ range: 'bytes=0-1' },
		{ 'cache-control': 'no-store' },
	])
		await run(github.raw('GET /user', { headers }));
	await run(Stream.runDrain(github.bodyStream('GET /user')));
	await run(github.raw('POST /user'));
	const injected = await run(
		makeGitHub({
			etagCache,
			httpClient: HttpClient.make((request) => {
				calls.push(request.headers['if-none-match'] ?? null);
				return Effect.succeed(HttpClientResponse.fromWeb(request, modified()));
			}),
		}),
	);
	await run(injected.raw('GET /user'));
	expect(calls).toEqual([null, '"manual"', null, null, null, null, null, null]);
});

test('new validators replace older ones and uncacheable responses evict the entry', async () => {
	const cases: Record<string, string>[] = [
		{ 'cache-control': 'private, no-store', etag },
		{ vary: '*', etag },
		{ 'set-cookie': 'session', etag },
		{},
	];
	for (const headers of cases) {
		const calls: (string | null)[] = [];
		const github = await run(
			makeGitHub({
				etagCache: makeInMemoryETagCache(),
				fetch: async (_, init) => {
					calls.push(validator(init));
					if (calls.length === 1) return modified();
					if (calls.length === 2) return Response.json(2, { headers: { etag: '"def"' } });
					return Response.json(3, { headers });
				},
			}),
		);
		for (let i = 0; i < 4; i++) await run(github.raw('GET /x'));
		expect(calls).toEqual([null, etag, '"def"', null]);
	}
});

test('a redirect can neither forward the validator nor restore a body from another resource', async () => {
	const calls: (string | null)[] = [];
	const github = await run(
		makeGitHub({
			etagCache: makeInMemoryETagCache(),
			fetch: async (url, init) => {
				calls.push(validator(init));
				if (calls.length === 1) return modified();
				return url.endsWith('/user') ? Response.redirect('https://cdn.example/archive') : unchanged();
			},
		}),
	);
	await run(github.raw('GET /user'));
	expect((await run(Effect.flip(github.raw('GET /user')))).status).toBe(304);
	expect(calls).toEqual([null, etag, null]);
});

test('invalid storage, failed reads and writes leave the network path usable', async () => {
	for (const value of [
		Effect.succeed('bad json'),
		Effect.fail('offline'),
		Effect.succeed(JSON.stringify({ key: 'other', headers: { etag }, data: 999 })),
	]) {
		const cache = makeETagCache({
			get: () => value,
			set: () => Effect.fail('offline'),
			remove: () => Effect.fail('offline'),
		});
		const github = await run(
			makeGitHub({
				etagCache: cache,
				fetch: async (_, init) => (validator(init) ? unchanged() : modified()),
			}),
		);
		expect((await run(github.raw('GET /user'))).data).toEqual({ id: 1 });
	}
});

test('an unrelated 304 ETag fails closed and clears the old validator', async () => {
	const calls: (string | null)[] = [];
	const github = await run(
		makeGitHub({
			etagCache: makeInMemoryETagCache(),
			fetch: async (_, init) => {
				calls.push(validator(init));
				return validator(init) ? unchanged({ etag: '"another"' }) : modified();
			},
		}),
	);
	await run(github.raw('GET /user'));
	expect((await run(Effect.flip(github.raw('GET /user')))).status).toBe(304);
	await run(github.raw('GET /user'));
	expect(calls).toEqual([null, etag, null]);
});

test('memory stores stay bounded and disabled clients never use validators', async () => {
	expect(() => makeInMemoryETagCache(0)).toThrow();
	for (const etagCache of [undefined, makeInMemoryETagCache(1)]) {
		const calls: (string | null)[] = [];
		const github = await run(
			makeGitHub({
				etagCache,
				fetch: async (_, init) => {
					calls.push(validator(init));
					return modified();
				},
			}),
		);
		for (const path of ['/a', '/b', '/a', '/a']) await run(github.raw(`GET ${path}`));
		expect(calls).toEqual([null, null, null, etagCache ? etag : null]);
	}
});

for (const evict of [false, true]) {
	test(`a late 304 cannot undo a newer ${evict ? 'no-store response' : 'cache entry'}`, async () => {
		const started = Promise.withResolvers<void>();
		const delayed = Promise.withResolvers<Response>();
		const validators: (string | null)[] = [];
		const github = await run(
			makeGitHub({
				etagCache: makeInMemoryETagCache(),
				fetch: async (_, init) => {
					validators.push(validator(init));
					if (validators.length === 1) return modified();
					if (validators.length === 2) {
						started.resolve();
						return delayed.promise;
					}
					return Response.json(
						{ id: 2 },
						{ headers: { etag: '"new"', 'cache-control': evict ? 'no-store' : 'private' } },
					);
				},
			}),
		);
		const read = () => run(github.raw('GET /user'));
		await read();
		const older = read();
		await started.promise;
		await read();
		delayed.resolve(unchanged());
		expect((await older).data).toEqual({ id: 1 });
		await read();
		expect(validators).toEqual([null, etag, etag, evict ? null : '"new"']);
	});
}

for (const evict of [false, true]) {
	test(`interrupting a 304 ${evict ? 'removal' : 'write'} cannot undo another cache's newer entry`, async () => {
		const started = Promise.withResolvers<void>();
		const release = Promise.withResolvers<void>();
		const fetched = Promise.withResolvers<void>();
		let value: string | undefined;
		let aborted = false;
		let mutations = 0;
		const mutate = (next?: string) =>
			Effect.promise(async (signal) => {
				if (++mutations === 2) {
					started.resolve();
					await release.promise;
					aborted = signal.aborted;
				}
				value = next;
			});
		const store = {
			get: () => Effect.sync(() => value),
			set: (_key: string, next: string) => mutate(next),
			remove: () => mutate(),
		};
		const first = await run(
			makeGitHub({
				etagCache: makeETagCache(store),
				fetch: async (_, init) =>
					validator(init) ? unchanged(evict ? { 'cache-control': 'no-store' } : {}) : modified(),
			}),
		);
		const second = await run(
			makeGitHub({
				etagCache: makeETagCache(store),
				fetch: async () => {
					fetched.resolve();
					return Response.json({ id: 2 }, { headers: { etag: '"new"' } });
				},
			}),
		);
		await run(first.raw('GET /user'));
		const controller = new AbortController();
		const older = Effect.runPromiseExit(first.raw('GET /user'), { signal: controller.signal });
		await started.promise;
		controller.abort();
		const newer = run(second.raw('GET /user'));
		await fetched.promise;
		release.resolve();
		const [exit] = await Promise.all([older, newer]);
		expect(exit._tag).toBe('Failure');
		expect(aborted).toBe(false);
		expect(JSON.parse(value ?? 'null')?.data).toEqual({ id: 2 });
	});
}

test('conditional GETs respect both client and request redirect settings', async () => {
	const calls: (string | null)[] = [];
	const github = await run(
		makeGitHub({
			etagCache: makeInMemoryETagCache(),
			followRedirects: false,
			fetch: async (url, init) => {
				calls.push(validator(init));
				if (calls.length === 1) return modified();
				return url.endsWith('/user')
					? Response.redirect('https://cdn.example/archive')
					: Response.json({ id: 2 });
			},
		}),
	);
	await run(github.raw('GET /user'));
	const failure = await run(Effect.flip(github.raw('GET /user')));
	expect(failure.status).toBe(302);
	expect(failure.headers?.location).toBe('https://cdn.example/archive');
	expect(calls).toEqual([null, etag]);
	const followed = await run(github.request('GET /user', undefined, { followRedirects: true }));
	expect(followed.data.id).toBe(2);
	expect(calls).toEqual([null, etag, etag, null]);
});

for (const hit of [true, false])
	for (const olderFirst of [true, false])
		for (const evict of [true, false]) {
			test(`latest lookup wins (hit=${hit}, older first=${olderFirst}, eviction=${evict})`, async () => {
				const pending = [Promise.withResolvers<Response>(), Promise.withResolvers<Response>()];
				const ready = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
				let index = hit ? -1 : 0;
				const github = await run(
					makeGitHub({
						etagCache: makeInMemoryETagCache(),
						fetch: async (_, init) => {
							const i = index++;
							if (i < 0) return modified();
							if (i === 2) return Response.json({ validator: validator(init) });
							ready[i].resolve();
							return pending[i].promise;
						},
					}),
				);
				const read = () => run(github.raw('GET /user'));
				if (hit) await read();
				const first = read();
				await ready[0].promise;
				const second = read();
				await ready[1].promise;
				const fresh = Response.json({ id: 2 }, { headers: { etag: '"new"' } });
				const stale = Response.json({ id: 3 }, { headers: { 'cache-control': 'no-store' } });
				for (const i of olderFirst ? [0, 1] : [1, 0]) {
					pending[i].resolve(Boolean(i) === evict ? stale : fresh);
					await [first, second][i];
				}
				expect((await read()).data).toEqual({ validator: evict ? null : '"new"' });
			});
		}

test('a late 304 cannot update an identical entry reinserted after eviction', async () => {
	const ready = Promise.withResolvers<void>();
	const delayed = Promise.withResolvers<Response>();
	let value: string | undefined;
	let calls = 0;
	const client = await run(
		makeGitHub({
			etagCache: makeETagCache({
				get: () => Effect.sync(() => value),
				set: (_, next) =>
					Effect.sync(() => {
						value = next;
					}),
				remove: () =>
					Effect.sync(() => {
						value = undefined;
					}),
			}),
			fetch: async () => {
				switch (++calls) {
					case 2:
						ready.resolve();
						return delayed.promise;
					case 3:
						return unchanged({ 'cache-control': 'no-store' });
					default:
						return modified();
				}
			},
		}),
	);
	const read = () => run(client.raw('GET /user'));
	await read();
	const original = value;
	const old = read();
	await ready.promise;
	await read();
	expect(value).toBeUndefined();
	await read();
	expect(value).toBe(original);
	delayed.resolve(unchanged({ 'x-stale': 'true' }));
	await old;
	expect(value).toBe(original);
});

test('no-store evicts a write that was still pending at lookup', async () => {
	const started = Promise.withResolvers<void>();
	const release = Promise.withResolvers<void>();
	const missed = Promise.withResolvers<void>();
	let value: string | undefined;
	let calls = 0;
	const client = await run(
		makeGitHub({
			etagCache: makeETagCache({
				get: () => Effect.sync(() => value),
				set: (_, next) =>
					Effect.promise(async () => {
						started.resolve();
						await release.promise;
						value = next;
					}),
				remove: () =>
					Effect.sync(() => {
						value = undefined;
					}),
			}),
			fetch: async (_, init) => {
				if (++calls === 1) return modified();
				if (calls === 2) {
					missed.resolve();
					return Response.json({}, { headers: { 'cache-control': 'no-store' } });
				}
				return Response.json({ validator: validator(init) });
			},
		}),
	);
	const read = () => run(client.raw('GET /user'));
	const first = read();
	await started.promise;
	const second = read();
	await missed.promise;
	release.resolve();
	await Promise.all([first, second]);
	expect((await read()).data).toEqual({ validator: null });
});
