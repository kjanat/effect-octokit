import { expect, test } from 'bun:test';
import { Octokit } from '@octokit/core';
import { Effect, Fiber, Stream } from 'effect';
import { composePaginateRest } from '../../src/octokit/plugins/index.ts';
import { requestUrl } from '../../tools/fixtures/request.ts';

test('standalone pagination supports independent streams, collection and early mapper exit', async () => {
	const signals: AbortSignal[] = [];
	const client = new Octokit({
		request: {
			fetch: async (input: string | URL | Request, init?: RequestInit) => {
				if (!init?.signal) throw new Error('Missing transport signal');
				signals.push(init.signal);
				const page = requestUrl(input).searchParams.get('page') ?? '1';
				return new Response(JSON.stringify([{ id: Number(page) }]), {
					headers: {
						'content-type': 'application/json',
						...(page === '1' ? { link: '<https://api.github.com/items?page=2>; rel="next"' } : {}),
					},
				});
			},
		},
	});
	const pages = composePaginateRest.iterator<{ id: number }>(client, 'GET /items');
	expect(signals).toHaveLength(0);
	expect((await Effect.runPromise(Stream.runCollect(pages))).map((p) => p.data[0].id)).toEqual([1, 2]);
	expect(
		(await Effect.runPromise(Stream.runCollect(pages.pipe(Stream.take(1))))).map((p) => p.data[0].id),
	).toEqual([1]);
	expect(signals).toHaveLength(3);
	expect(signals.every(Boolean)).toBe(true);
	const mapped = composePaginateRest(
		client,
		'GET /repos/{owner}/{repo}/pulls',
		{ owner: 'o', repo: 'r' },
		(page, done) => {
			done();
			return page.data.map((item) => item.id);
		},
	);
	expect(await Effect.runPromise(mapped)).toEqual([1]);
	expect(signals).toHaveLength(4);
});

test('standalone pagination honors an already aborted default signal', async () => {
	const controller = new AbortController();
	controller.abort();
	let requests = 0;
	const client = new Octokit({
		request: {
			signal: controller.signal,
			fetch: async () => {
				requests++;
				return new Response('[]');
			},
		},
	});
	expect((await Effect.runPromise(Effect.flip(composePaginateRest(client, 'GET /items'))))._tag).toBe(
		'Cancelled',
	);
	expect(
		(
			await Effect.runPromise(
				Effect.flip(Stream.runCollect(composePaginateRest.iterator(client, 'GET /items'))),
			)
		)._tag,
	).toBe('Cancelled');
	expect(requests).toBe(0);
});

test('standalone pagination accepts endpoint options and effectified methods', async () => {
	const { wrapRequest } = await import('../../src/octokit/client/index.ts');
	const client = new Octokit({
		request: {
			fetch: async () => new Response('[{"id":7}]', { headers: { 'content-type': 'application/json' } }),
		},
	});
	const optionsResult = await Effect.runPromise(
		composePaginateRest<{ id: number }, number>(client, { method: 'GET', url: '/items' }, (page, done) => {
			done();
			return page.data.map((item) => item.id);
		}),
	);
	expect(optionsResult).toEqual([7]);
	const method = wrapRequest(client.request.defaults({ method: 'GET', url: '/items' }));
	const result = await Effect.runPromise(Stream.runCollect(composePaginateRest.iterator(client, method)));
	expect(result[0].data).toEqual([{ id: 7 }]);
});

test('interrupting standalone traversal aborts its second page', async () => {
	let started!: () => void;
	const pageStarted = new Promise<void>((resolve) => {
		started = resolve;
	});
	let aborted = false;
	const client = new Octokit({
		request: {
			fetch: async (input: string | URL | Request, init?: RequestInit) => {
				if (requestUrl(input).searchParams.has('page')) {
					const signal = init?.signal;
					if (!signal) throw new Error('Missing second-page signal');
					started();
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
			},
		},
	});
	const fiber = Effect.runFork(Stream.runCollect(composePaginateRest.iterator(client, 'GET /items')));
	await pageStarted;
	await Effect.runPromise(Fiber.interrupt(fiber));
	expect(aborted).toBe(true);
});
