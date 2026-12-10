import { expect, test } from 'bun:test';
import assert from 'node:assert/strict';
import { Context, Effect, Stream } from 'effect';
import { Octokit } from 'octokit';
import type { GitHubClient } from '../../src/index.ts';
import { fromOctokit, GitHub, layerFor, layerFromConstructor, layerFromOctokit } from '../../src/index.ts';
import { requestUrl } from '../../tools/fixtures/request.ts';

const response = () =>
	new Response(JSON.stringify({ number: 42 }), {
		status: 200,
		headers: { 'content-type': 'application/json', 'x-test': 'yes' },
	});

test('requests are cold, repeatable, and preserve the upstream response', async () => {
	const calls: string[] = [];
	const raw = new Octokit({
		request: {
			fetch: async (input: RequestInfo | URL) => {
				calls.push(requestUrl(input).href);
				return response();
			},
		},
	});
	const client = fromOctokit(raw);
	const effect = client.rest.pulls.get({ owner: 'example', repo: 'project', pull_number: 42 });
	expect(calls).toEqual([]);
	const first = await Effect.runPromise(effect);
	const second = await Effect.runPromise(effect);
	expect(calls).toEqual([
		'https://api.github.com/repos/example/project/pulls/42',
		'https://api.github.com/repos/example/project/pulls/42',
	]);
	expect(first.data.number).toBe(42);
	expect(first.status).toBe(200);
	expect(first.headers['x-test']).toBe('yes');
	expect(second).toEqual(first);
});

test('the layer supplies the borrowed client and use receives its identity', async () => {
	const raw = new Octokit({ request: { fetch: async () => response() } });
	const program = Effect.gen(function* () {
		const github = yield* GitHub;
		return yield* github.use((instance, signal) => Promise.resolve({ instance, signal }));
	});
	const result = await Effect.runPromise(Effect.provide(program, layerFromOctokit(raw)));
	expect(result.instance).toBe(raw);
	expect(result.signal).toBeInstanceOf(AbortSignal);
});

test('interrupting one concurrent request aborts only its transport', async () => {
	const signals: AbortSignal[] = [];
	const releases: Array<() => void> = [];
	const { promise: bothEntered, resolve: entered } = Promise.withResolvers<void>();
	const raw = new Octokit({
		request: {
			fetch: (_input: RequestInfo | URL, init?: RequestInit) =>
				new Promise<Response>((resolve, reject) => {
					const signal = init?.signal;
					if (!signal) throw new Error('Expected a request signal');
					signals.push(signal);
					signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
						once: true,
					});
					releases.push(() => resolve(response()));
					if (signals.length === 2) entered();
				}),
		},
	});
	const effect = fromOctokit(raw).request('GET /repos/{owner}/{repo}', { owner: 'example', repo: 'project' });
	const controller = new AbortController();
	const first = Effect.runPromise(effect, { signal: controller.signal });
	const second = Effect.runPromise(effect);
	await bothEntered;
	controller.abort();
	await assert.rejects(first);
	expect(signals[0]?.aborted).toBe(true);
	expect(signals[1]?.aborted).toBe(false);
	releases[1]?.();
	expect((await second).status).toBe(200);
});

test('an already aborted caller signal does not start a request', async () => {
	let calls = 0;
	const raw = new Octokit({
		request: {
			fetch: async () => {
				calls += 1;
				return response();
			},
		},
	});
	const controller = new AbortController();
	controller.abort();
	const effect = fromOctokit(raw).request('GET /repos/{owner}/{repo}', {
		owner: 'example',
		repo: 'project',
		request: { signal: controller.signal },
	});
	await assert.rejects(Effect.runPromise(effect));
	expect(calls).toBe(0);
});

test('raw request options match a separately configured Octokit', async () => {
	const requests: Array<{ url: string; method: string | undefined; body: BodyInit | null | undefined }> = [];
	const makeClient = () =>
		new Octokit({
			throttle: { enabled: false },
			request: {
				fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
					requests.push({ url: requestUrl(input).href, method: init?.method, body: init?.body });
					return response();
				},
			},
		});
	const options = {
		method: 'POST',
		url: '/repos/{owner}/{repo}/issues',
		owner: 'example',
		repo: 'project',
		title: 'Example',
	};
	const expected = await makeClient().request<{ number: number }>(options);
	const actual = await Effect.runPromise(fromOctokit(makeClient()).request<{ number: number }>(options));
	expect(requests[1]).toEqual(requests[0]);
	expect(actual).toEqual(expected);
	expect(actual.data.number).toBe(42);
});

test('typed request routes preserve upstream responses and request defaults supply a URL', async () => {
	const paths: string[] = [];
	const raw = new Octokit({
		throttle: { enabled: false },
		request: {
			fetch: async (input: RequestInfo | URL) => {
				paths.push(requestUrl(input).pathname);
				return response();
			},
		},
	});
	const client = fromOctokit(raw);
	const route = 'GET /repos/{owner}/{repo}/pulls/{pull_number}';
	const parameters = { owner: 'example', repo: 'project', pull_number: 42 };
	const expected = await raw.request(route, parameters);
	const actual = await Effect.runPromise(client.request(route, parameters));
	assert.deepEqual(actual, expected);
	expect(actual.data.number).toBe(42);
	const defaulted = client.request
		.defaults({ url: undefined })
		.defaults({ url: '/old-default-pull' } as const)
		.defaults({ url: '/default-pull' } as const)
		.defaults({ url: undefined });
	expect((await Effect.runPromise(defaulted<{ number: number }>({}))).data.number).toBe(42);
	expect(paths).toEqual([
		'/repos/example/project/pulls/42',
		'/repos/example/project/pulls/42',
		'/default-pull',
	]);
});

test('the facade delegates REST pagination and preserves logging and retry objects', async () => {
	const raw = new Octokit({
		throttle: { enabled: false },
		request: {
			fetch: async (input: RequestInfo | URL) => {
				const url = requestUrl(input);
				const page = Number(url.searchParams.get('page') ?? 1);
				return Response.json([{ id: page }], {
					headers: page === 1 ? { link: '<https://api.github.com/items?page=2>; rel="next"' } : {},
				});
			},
		},
	});
	const client = fromOctokit(raw);
	expect(client.log).toBe(raw.log);
	expect(client.retry).toBe(raw.retry);
	const pages = await Effect.runPromise(Stream.runCollect(client.pages<{ id: number }>('GET /items')));
	expect(pages.map((page) => page.data[0]?.id)).toEqual([1, 2]);
	const items = await Effect.runPromise(Stream.runCollect(client.items<{ id: number }>('GET /items')));
	expect(items).toEqual([{ id: 1 }, { id: 2 }]);
	expect(await Effect.runPromise(client.paginate<{ id: number }>('GET /items'))).toEqual(items);
});

test('generic client facades preserve falsy passthrough values and bind only actual REST aliases', async () => {
	const repos = { get: async () => 'repos' };
	const issues = { list: async () => 'rest issues' };
	const raw = {
		rest: { repos, issues },
		repos,
		issues: { list: async () => 'unrelated issues' },
		log: false,
		retry: undefined,
	};
	const client = fromOctokit(raw);
	expect(client.log).toBe(false);
	expect(Object.hasOwn(client, 'retry')).toBe(true);
	expect(client.retry).toBeUndefined();
	expect(client.repos).toBe(client.rest.repos);
	if (!client.repos) throw new Error('Expected the repos alias');
	expect(await Effect.runPromise(client.repos.get())).toBe('repos');
	expect(client.issues).toBeUndefined();
	expect(await Effect.runPromise(client.rest.issues.list())).toBe('rest issues');
});

test('legacy REST aliases cannot override or masquerade as reserved facade capabilities', async () => {
	const use = { list: async () => 'REST use namespace' };
	const graphql = { list: async () => 'REST GraphQL namespace' };
	const raw = { use, graphql, rest: { use, graphql } };
	const client = fromOctokit(raw);
	expect(await Effect.runPromise(client.use((original) => original))).toBe(raw);
	expect(await Effect.runPromise(client.rest.use.list())).toBe('REST use namespace');
	expect(await Effect.runPromise(client.rest.graphql.list())).toBe('REST GraphQL namespace');
	expect('graphql' in client).toBe(false);
});

test('invalid optional callables are omitted even when neighboring capabilities work', async () => {
	const raw = new Octokit({ request: { fetch: async () => response() } });
	const invalidPaginator = Object.assign(() => Promise.resolve([]), { iterator: 0 });
	const adapted = fromOctokit({
		request: raw.request,
		auth: false,
		paginate: invalidPaginator,
	});
	expect('auth' in adapted).toBe(false);
	expect('paginate' in adapted).toBe(false);
	expect('pages' in adapted).toBe(false);
	expect('items' in adapted).toBe(false);
	expect((await Effect.runPromise(adapted.request('GET /user'))).status).toBe(200);
});

test.each(['before', 'after', 'error', 'wrap', 'remove'])(
	'the facade rejects a hook collection with a non-callable %s helper',
	(helper) => {
		const raw = new Octokit();
		const malformedHook = Object.assign(raw.hook, { [helper]: 0 });
		expect('hook' in fromOctokit({ hook: malformedHook })).toBe(false);
	},
);

test('facade request and GraphQL bindings both require callable defaults and endpoint metadata', () => {
	const withEndpointOverride = (override: object) => {
		const raw = new Octokit();
		Object.assign(raw.request.endpoint, override);
		return raw.request;
	};
	const malformedCallables = [
		Object.assign(new Octokit().request, { defaults: 0 }),
		Object.assign(new Octokit().request, { endpoint: { DEFAULTS: {} } }),
		withEndpointOverride({ DEFAULTS: null }),
		withEndpointOverride({ defaults: 0 }),
		withEndpointOverride({ merge: 0 }),
		withEndpointOverride({ parse: 0 }),
	];
	for (const callable of malformedCallables) {
		const facade = fromOctokit({ request: callable, graphql: callable });
		expect('request' in facade).toBe(false);
		expect('graphql' in facade).toBe(false);
	}
});

test('constructor layers acquire a client lazily', async () => {
	let constructions = 0;
	class CountingOctokit extends Octokit {
		constructor() {
			super();
			constructions += 1;
		}
	}
	const layer = layerFromConstructor(CountingOctokit);
	expect(constructions).toBe(0);
	const program = Effect.gen(function* () {
		const github = yield* GitHub;
		return yield* github.use((raw) => raw instanceof CountingOctokit);
	});
	expect(await Effect.runPromise(Effect.provide(program, layer))).toBe(true);
	expect(constructions).toBe(1);
});

test('a typed service retains its supplied client', async () => {
	const raw = Object.assign(new Octokit(), { custom: { value: 42 } });
	class CustomGitHub extends Context.Service<CustomGitHub, GitHubClient<typeof raw>>()('test/CustomGitHub') {}
	const program = Effect.gen(function* () {
		const github = yield* CustomGitHub;
		return yield* github.use((client) => client.custom.value);
	});
	expect(await Effect.runPromise(Effect.provide(program, layerFor(CustomGitHub, raw)))).toBe(42);
});
