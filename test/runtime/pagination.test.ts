import { describe, expect, test } from 'bun:test';
import { Effect, Fiber, Stream } from 'effect';
import { Octokit } from 'octokit';
import { bindPagination } from '../../src/octokit/pagination/index.ts';
import { requestUrl } from '../../tools/fixtures/request.ts';

describe('pagination', () => {
	test('starts fresh, stops early and forwards the signal to both pages', async () => {
		const signals: AbortSignal[] = [];
		const fetcher = async (input: string | URL | Request, init?: RequestInit) => {
			if (!init?.signal) throw new Error('Missing page signal');
			signals.push(init.signal);
			const url = requestUrl(input);
			const page = url.searchParams.get('page') ?? '1';
			return new Response(JSON.stringify([{ id: Number(page) }]), {
				headers: {
					'content-type': 'application/json',
					...(page === '1' ? { link: '<https://api.github.com/items?page=2>; rel="next"' } : {}),
				},
			});
		};
		const client = new Octokit({ request: { fetch: fetcher } });
		const { pages, items, paginate } = bindPagination(client);
		const stream = pages<{ id: number }>('GET /items');
		expect((await Effect.runPromise(Stream.runCollect(stream))).map((p) => p.data[0].id)).toEqual([1, 2]);
		expect(signals).toHaveLength(2);
		expect(signals.every(Boolean)).toBe(true);
		expect(
			(
				await Effect.runPromise(Stream.runCollect(items<{ id: number }>('GET /items').pipe(Stream.take(1))))
			).map((p) => p.id),
		).toEqual([1]);
		expect(signals).toHaveLength(3);
		expect(
			await Effect.runPromise(
				paginate('GET /repos/{owner}/{repo}/pulls', { owner: 'o', repo: 'r' }, (page, done) => {
					done();
					return page.data.map((item) => item.id);
				}),
			),
		).toEqual([1]);
		expect(signals).toHaveLength(4);
	});
});

test('interrupting a second page aborts its fetch', async () => {
	let secondStarted!: () => void;
	let aborted = false;
	const started = new Promise<void>((resolve) => {
		secondStarted = resolve;
	});
	const fetcher = async (input: string | URL | Request, init?: RequestInit) => {
		if (requestUrl(input).searchParams.get('page') === '2') {
			if (!init?.signal) throw new Error('Missing page signal');
			const signal = init.signal;
			secondStarted();
			return new Promise<Response>((_, reject) =>
				signal.addEventListener(
					'abort',
					() => {
						aborted = true;
						reject(new Error('aborted'));
					},
					{ once: true },
				),
			);
		}
		return new Response('[{"id":1}]', {
			headers: {
				'content-type': 'application/json',
				link: '<https://api.github.com/items?page=2>; rel="next"',
			},
		});
	};
	const { pages } = bindPagination(new Octokit({ request: { fetch: fetcher } }));
	const fiber = Effect.runFork(Stream.runCollect(pages<{ id: number }>('GET /items')));
	await started;
	await Effect.runPromise(Fiber.interrupt(fiber));
	expect(aborted).toBe(true);
});

test('accepts an effectified endpoint method', async () => {
	const { bindRest } = await import('../../src/octokit/rest/index.ts');
	const client = new Octokit({
		request: {
			fetch: async () => new Response('[{"id":7}]', { headers: { 'content-type': 'application/json' } }),
		},
	});
	const endpoint = bindRest(client).pulls.list;
	const { items } = bindPagination(client);
	const result = await Effect.runPromise(Stream.runCollect(items(endpoint, { owner: 'o', repo: 'r' })));
	expect(result.map((item) => item.id)).toEqual([7]);
});

test('GraphQL pagination yields pages and merges results', async () => {
	const { paginateGraphQL } = await import('@octokit/plugin-paginate-graphql');
	const { bindGraphqlPagination } = await import('../../src/octokit/pagination/index.ts');
	const GraphqlOctokit = Octokit.plugin(paginateGraphQL);
	let calls = 0;
	const client = new GraphqlOctokit({
		request: {
			fetch: async () => {
				calls++;
				const response = new Response(
					JSON.stringify({
						data: {
							repository: {
								issues: {
									nodes: [{ id: String(calls) }],
									pageInfo: { hasNextPage: calls % 2 === 1, endCursor: calls % 2 === 1 ? 'one' : 'two' },
								},
							},
						},
					}),
					{ headers: { 'content-type': 'application/json' } },
				);
				return response;
			},
		},
	});
	const paginate = bindGraphqlPagination(client);
	const query =
		'query($cursor: String) { repository { issues(first: 1, after: $cursor) { nodes { id } pageInfo { hasNextPage endCursor } } } }';
	type Result = { repository: { issues: { nodes: Array<{ id: string }> } } };
	const pages = await Effect.runPromise(Stream.runCollect(paginate.iterator<Result>(query)));
	expect(pages.map((page) => page.repository.issues.nodes[0].id)).toEqual(['1', '2']);
	const merged = await Effect.runPromise(paginate<Result>(query));
	expect(merged.repository.issues.nodes.map((node) => node.id)).toEqual(['3', '4']);
});

test('retains normalized search metadata and follows an empty page', async () => {
	let calls = 0;
	const client = new Octokit({
		request: {
			fetch: async () => {
				calls++;
				const response = new Response(
					JSON.stringify({
						total_count: 1,
						incomplete_results: false,
						items: calls === 1 ? [] : [{ id: 9 }],
					}),
					{
						headers: {
							'content-type': 'application/json',
							...(calls === 1 ? { link: '<https://api.github.com/search/issues?page=2>; rel="next"' } : {}),
						},
					},
				);
				Object.defineProperty(response, 'url', { value: 'https://api.github.com/search/issues?page=2' });
				return response;
			},
		},
	});
	const { pages } = bindPagination(client);
	const results = await Effect.runPromise(Stream.runCollect(pages('GET /search/issues', { q: 'test' })));
	expect(results).toHaveLength(2);
	expect(results[0].data.total_count).toBe(1);
	expect(results[0].data.incomplete_results).toBe(false);
	expect(results[1].data[0].id).toBe(9);
});

test('awaits asynchronous iterator cleanup and reports factory errors', async () => {
	const { fromIterator } = await import('../../src/effect/streams/index.ts');
	let finish!: () => void;
	let started = false;
	const cleanup = new Promise<void>((resolve) => {
		finish = resolve;
	});
	const stream = fromIterator(() => ({
		[Symbol.asyncIterator]() {
			return {
				next: async () => ({ value: 1, done: false as const }),
				return: async () => {
					started = true;
					await cleanup;
					return { value: undefined, done: true as const };
				},
			};
		},
	}));
	let completed = false;
	const result = Effect.runPromise(Stream.runCollect(stream.pipe(Stream.take(1)))).then(() => {
		completed = true;
	});
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(started).toBe(true);
	expect(completed).toBe(false);
	finish();
	await result;
	expect(completed).toBe(true);
	const failing = fromIterator(() => {
		throw new Error('factory');
	});
	const error = await Effect.runPromise(Effect.flip(Stream.runCollect(failing)));
	expect(error._tag).toBe('UnknownError');
});

test('classifies GraphQL pagination protocol errors and preserves partial GraphQL data', async () => {
	const { paginateGraphQL } = await import('@octokit/plugin-paginate-graphql');
	const { bindGraphqlPagination } = await import('../../src/octokit/pagination/index.ts');
	const GraphqlOctokit = Octokit.plugin(paginateGraphQL);
	let payload: unknown = { data: { repository: { issues: { nodes: [] } } } };
	const client = new GraphqlOctokit({
		request: {
			fetch: async () =>
				new Response(JSON.stringify(payload), { headers: { 'content-type': 'application/json' } }),
		},
	});
	const paginate = bindGraphqlPagination(client);
	const query =
		'query($cursor: String) { repository { issues(first: 1, after: $cursor) { nodes { id } pageInfo { hasNextPage endCursor } } } }';
	const missing = await Effect.runPromise(Effect.flip(Stream.runCollect(paginate.iterator(query))));
	expect(missing._tag).toBe('PaginationError');
	payload = {
		data: { repository: { issues: { nodes: [], pageInfo: { hasNextPage: true, endCursor: 'same' } } } },
	};
	const repeated = await Effect.runPromise(Effect.flip(paginate(query)));
	expect(repeated._tag).toBe('PaginationError');
	payload = {
		data: { repository: null },
		errors: [{ message: 'partial', path: ['repository'], extensions: { code: 'FAIL' } }],
	};
	const partial = await Effect.runPromise(Effect.flip(Stream.runCollect(paginate.iterator(query))));
	expect(partial._tag).toBe('GraphqlError');
	if (partial._tag === 'GraphqlError') expect(partial.data).toEqual({ repository: null });
});

test('interrupts a blocked opaque iterator without waiting for its return', async () => {
	const { fromIterator } = await import('../../src/effect/streams/index.ts');
	let release!: () => void;
	let entered!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	const started = new Promise<void>((resolve) => {
		entered = resolve;
	});
	let cleaned = false;
	async function* source() {
		try {
			entered();
			await gate;
			yield 1;
		} finally {
			cleaned = true;
		}
	}
	const fiber = Effect.runFork(Stream.runCollect(fromIterator(() => source())));
	await started;
	await Effect.runPromise(Fiber.interrupt(fiber));
	expect(cleaned).toBe(false);
	release();
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(cleaned).toBe(true);
});

test('pre-aborted default signals prevent pagination fetches', async () => {
	const controller = new AbortController();
	controller.abort();
	let calls = 0;
	const client = new Octokit({
		request: {
			signal: controller.signal,
			fetch: async () => {
				calls++;
				return new Response('[]');
			},
		},
	});
	const pagination = bindPagination(client);
	const result = await Effect.runPromise(Effect.flip(pagination.paginate('GET /items')));
	expect(result._tag).toBe('Cancelled');
	const pageResult = await Effect.runPromise(Effect.flip(Stream.runCollect(pagination.pages('GET /items'))));
	expect(pageResult._tag).toBe('Cancelled');
	expect(calls).toBe(0);
});

test('pre-aborted GraphQL defaults stop collection and page fetches', async () => {
	const { paginateGraphQL } = await import('@octokit/plugin-paginate-graphql');
	const { bindGraphqlPagination } = await import('../../src/octokit/pagination/index.ts');
	const GraphqlOctokit = Octokit.plugin(paginateGraphQL);
	const controller = new AbortController();
	controller.abort();
	let calls = 0;
	const client = new GraphqlOctokit({
		request: {
			signal: controller.signal,
			fetch: async () => {
				calls++;
				return new Response('{}');
			},
		},
	});
	const paginate = bindGraphqlPagination(client);
	expect((await Effect.runPromise(Effect.flip(paginate('query { viewer { login } }'))))._tag).toBe(
		'Cancelled',
	);
	expect(
		(await Effect.runPromise(Effect.flip(Stream.runCollect(paginate.iterator('query { viewer { login } }')))))
			._tag,
	).toBe('Cancelled');
	expect(calls).toBe(0);
});
