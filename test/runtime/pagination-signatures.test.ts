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
