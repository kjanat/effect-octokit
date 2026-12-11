import { expect, test } from 'bun:test';
import { Effect, Stream } from 'effect';
import { Octokit } from 'octokit';
import type { OctokitError } from '../../src/effect/errors/index.ts';
import { fromOctokit } from '../../src/index.ts';
import { composePaginateRest } from '../../src/octokit/plugins/index.ts';
import { requestUrl } from '../../tools/fixtures/request.ts';

type Repository = { id: number | bigint };

const raw = new Octokit({
	throttle: { enabled: false },
	retry: { enabled: false },
	request: {
		fetch: async (input: string | URL | Request) => {
			const url = requestUrl(input);
			if (url.pathname !== '/repositories' && url.pathname !== '/custom-repositories') {
				throw new Error(`Unexpected paginated URL ${url.href}`);
			}
			const page = Number(url.searchParams.get('page') ?? '1');
			const since = Number(url.searchParams.get('since') ?? '0');
			const id = (url.pathname === '/custom-repositories' ? 100 : 0) + since * 10 + page;
			const headers = new Headers({ 'content-type': 'application/json', 'x-page': String(page) });
			if (page === 1) {
				url.searchParams.set('page', '2');
				headers.set('link', `<${url.href}>; rel="next"`);
			}
			return Response.json([{ id }], { headers });
		},
	},
});
const facade = fromOctokit(raw);
const route = 'GET /repositories';
const parameters = { since: 2 };
const options = { method: 'GET', url: '/repositories', since: 3 } as const;
const method = facade.rest.repos.listPublic;
const customRoute = 'GET /custom-repositories';
const customParameters = { since: 4 };

test.each([
	['typed route', facade.pages(route, parameters), composePaginateRest.iterator(raw, route, parameters), 21],
	[
		'endpoint options',
		facade.pages<Repository>(options),
		composePaginateRest.iterator<Repository>(raw, options),
		31,
	],
	[
		'endpoint method',
		facade.pages(method, parameters),
		composePaginateRest.iterator(raw, method, parameters),
		21,
	],
	[
		'custom route',
		facade.pages<Repository>(customRoute, customParameters),
		composePaginateRest.iterator<Repository>(raw, customRoute, customParameters),
		141,
	],
])('pages and composed iterator yield full responses for %s', async (_label, pages, composedPages, id) => {
	for (const stream of [pages, composedPages]) {
		const responses = await Effect.runPromise(Stream.runCollect(stream));
		expect(responses.map(({ data, headers, status }) => [data, headers['x-page'], status])).toEqual([
			[[{ id }], '1', 200],
			[[{ id: id + 1 }], '2', 200],
		]);
	}
});

test.each([
	['typed route', facade.items(route, parameters), 21],
	['endpoint options', facade.items<Repository>(options), 31],
	['endpoint method', facade.items(method, parameters), 21],
	['custom route', facade.items<Repository>(customRoute, customParameters), 141],
])('items flattens both pages for %s', async (_label, items, id) => {
	expect(await Effect.runPromise(Stream.runCollect(items))).toEqual([{ id }, { id: id + 1 }]);
});

function mapFirstPage(page: { data: Repository[]; headers: Record<string, unknown> }, done: () => void) {
	done();
	return page.data.map(({ id }) => `${String(page.headers['x-page'])}:${String(id)}`);
}

test.each([
	[
		'typed route and mapper',
		facade.paginate(route, mapFirstPage),
		composePaginateRest(raw, route, mapFirstPage),
		['1:1'],
	],
	[
		'typed route, parameters and mapper',
		facade.paginate(route, parameters, mapFirstPage),
		composePaginateRest(raw, route, parameters, mapFirstPage),
		['1:21'],
	],
	[
		'typed route and parameters',
		facade.paginate(route, parameters),
		composePaginateRest(raw, route, parameters),
		[{ id: 21 }, { id: 22 }],
	],
	[
		'endpoint options and mapper',
		facade.paginate<Repository, string>(options, mapFirstPage),
		composePaginateRest<Repository, string>(raw, options, mapFirstPage),
		['1:31'],
	],
	[
		'endpoint options',
		facade.paginate<Repository>(options),
		composePaginateRest<Repository>(raw, options),
		[{ id: 31 }, { id: 32 }],
	],
	[
		'endpoint method and mapper',
		facade.paginate(method, mapFirstPage),
		composePaginateRest(raw, method, mapFirstPage),
		['1:1'],
	],
	[
		'endpoint method, parameters and mapper',
		facade.paginate(method, parameters, mapFirstPage),
		composePaginateRest(raw, method, parameters, mapFirstPage),
		['1:21'],
	],
	[
		'endpoint method and parameters',
		facade.paginate(method, parameters),
		composePaginateRest(raw, method, parameters),
		[{ id: 21 }, { id: 22 }],
	],
	[
		'custom route',
		facade.paginate<Repository>(customRoute, customParameters),
		composePaginateRest<Repository>(raw, customRoute, customParameters),
		[{ id: 141 }, { id: 142 }],
	],
])(
	'bound and composed pagination collect results for %s',
	async (_label, result, composedResult, expected) => {
		expect(await Effect.runPromise<unknown, OctokitError>(result)).toEqual(expected);
		expect(await Effect.runPromise<unknown, OctokitError>(composedResult)).toEqual(expected);
	},
);

test('bound and composed pagination concatenate mapper tuples across pages', async () => {
	const mapPage = (page: { data: Repository[]; headers: Record<string, unknown> }): [string, number] => [
		String(page.headers['x-page']),
		Number(page.data[0].id),
	];
	const expected = ['1', 21, '2', 22];
	for (const collection of [
		facade.paginate(route, parameters, mapPage),
		facade.paginate(method, parameters, mapPage),
		composePaginateRest(raw, route, parameters, mapPage),
		composePaginateRest(raw, method, parameters, mapPage),
	]) {
		expect(await Effect.runPromise(collection)).toEqual(expected);
	}
});

test('bound and composed search preserve metadata on pages and collect plain arrays', async () => {
	const search = new Octokit({
		throttle: { enabled: false },
		retry: { enabled: false },
		request: {
			fetch: async (input: string | URL | Request) => {
				const url = requestUrl(input);
				const responseUrl = url.href;
				const page = Number(url.searchParams.get('page') ?? '1');
				const headers = new Headers();
				if (page === 1) {
					url.searchParams.set('page', '2');
					headers.set('link', `<${url.href}>; rel="next"`);
				}
				const response = Response.json(
					{ total_count: 2, incomplete_results: false, items: [{ id: page }] },
					{ headers },
				);
				Object.defineProperty(response, 'url', { value: responseUrl });
				return response;
			},
		},
	});
	const client = fromOctokit(search);
	const searchRoute = 'GET /search/issues';
	const searchMethod = client.rest.search.issuesAndPullRequests;
	const query = { q: 'a' };
	type SearchItem = { id: number | bigint };
	type SearchPage = { data: SearchItem[] & { total_count?: number; incomplete_results?: boolean } };
	for (const pages of [
		client.pages(searchRoute, query),
		client.pages(searchMethod, query),
		composePaginateRest.iterator(search, searchRoute, query),
		composePaginateRest.iterator(search, searchMethod, query),
	]) {
		const responses = await Effect.runPromise(Stream.runCollect<SearchPage, OctokitError, never>(pages));
		expect(responses.map(({ data }) => [data[0].id, data.total_count, data.incomplete_results])).toEqual([
			[1, 2, false],
			[2, 2, false],
		]);
		for (const { data } of responses) {
			expect(data).not.toHaveProperty('items');
		}
	}
	for (const collection of [
		client.paginate(searchRoute, query),
		client.paginate(searchMethod, query),
		composePaginateRest(search, searchRoute, query),
		composePaginateRest(search, searchMethod, query),
	]) {
		const data = await Effect.runPromise<SearchItem[], OctokitError>(collection);
		expect(data.map(({ id }) => id)).toEqual([1, 2]);
		expect(data).not.toHaveProperty('total_count');
		expect(data).not.toHaveProperty('incomplete_results');
	}
});

test('bound and composed search expose the same synthetic empty page to streams and mappers', async () => {
	const raw = new Octokit({
		retry: { enabled: false },
		throttle: { enabled: false },
		request: { fetch: async () => new Response(null, { status: 409 }) },
	});
	const client = fromOctokit(raw);
	const route = 'GET /search/issues';
	const params = { q: 'a' };
	const empty: { status: 200; headers: Record<string, string>; data: [] } = {
		status: 200,
		headers: {},
		data: [],
	};
	for (const pages of [client.pages(route, params), composePaginateRest.iterator(raw, route, params)]) {
		expect(await Effect.runPromise(Stream.runCollect(pages))).toEqual([empty]);
	}
	const observed: unknown[] = [];
	await Effect.runPromise(
		client.paginate(route, params, (page) => {
			observed.push(page);
			return [page.url, page.data.total_count];
		}),
	);
	await Effect.runPromise(
		composePaginateRest(raw, route, params, (page) => {
			observed.push(page);
			return [page.url, page.data.total_count];
		}),
	);
	expect(observed).toEqual([empty, empty]);
});

test('pagination collects an object response as a single item', async () => {
	const metadata = { verifiable_password_authentication: true };
	const raw = new Octokit({ request: { fetch: async () => Response.json(metadata) } });
	const client = fromOctokit(raw);
	const method = client.rest.meta.get;
	for (const stream of [
		client.pages(method),
		client.pages('GET /meta'),
		client.pages(method.endpoint.merge({})),
		composePaginateRest.iterator(raw, method),
		composePaginateRest.iterator(raw, 'GET /meta'),
		composePaginateRest.iterator(raw, method.endpoint.merge({})),
	]) {
		const [page] = await Effect.runPromise(Stream.runCollect(stream));
		expect(page?.data).toEqual(metadata);
	}
	expect(await Effect.runPromise(client.paginate(method))).toEqual([metadata]);
	expect(await Effect.runPromise(composePaginateRest(raw, method))).toEqual([metadata]);
	expect(await Effect.runPromise(Stream.runCollect(client.items(method)))).toEqual([metadata]);
});

test('REST pagination collection and iteration retain their original receivers', async () => {
	const raw = new Octokit({ request: { fetch: async () => Response.json([]) } });
	const receivers: unknown[] = [];
	const wrapped = new Proxy(raw.paginate, {
		apply(target, receiver, args) {
			receivers.push(receiver);
			return Reflect.apply(target, receiver, args);
		},
	});
	wrapped.iterator = new Proxy(raw.paginate.iterator, {
		apply(target, receiver, args) {
			receivers.push(receiver);
			return Reflect.apply(target, receiver, args);
		},
	});
	raw.paginate = wrapped;
	const client = fromOctokit(raw);
	await Effect.runPromise(client.paginate('GET /repositories'));
	await Effect.runPromise(Stream.runCollect(client.pages('GET /repositories')));
	expect(receivers).toHaveLength(2);
	expect(receivers[0]).toBe(raw);
	expect(receivers[1]).toBe(raw.paginate);
});
