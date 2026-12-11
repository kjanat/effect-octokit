import { expect, test } from 'bun:test';
import { Octokit as Core } from '@octokit/core';
import { validate as validateGitHubQuery } from '@octokit/graphql-schema';
import { Effect, Stream } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit, GitHub } from '../../src/index.ts';
import { bindGraphql } from '../../src/octokit/graphql/index.ts';
import { bodyText, requestUrl } from '../../tools/fixtures/request.ts';

const json = (value: unknown) =>
	new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });

test('decorated REST calls match upstream requests and warnings', async () => {
	const requests: Array<{ url: string; method?: string; body?: BodyInit | null }> = [];
	const warnings: string[] = [];
	let hooks = 0;
	const raw = new Octokit({
		log: {
			debug: () => {},
			info: () => {},
			warn: (message: string) => {
				warnings.push(message);
			},
			error: () => {},
		},
		request: {
			fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
				requests.push({ url: requestUrl(url).href, method: init?.method, body: init?.body });
				return json({ ok: true });
			},
		},
	});
	raw.hook.before('request', () => {
		hooks++;
	});
	const adapter = fromOctokit(raw);
	const args = { owner: 'owner', repo: 'repo', branch: 'main', contexts: ['ci'] };
	await raw.rest.repos.setStatusCheckContexts(args);
	await Effect.runPromise(adapter.rest.repos.setStatusCheckContexts(args));
	expect(requests[1]).toEqual(requests[0]);
	expect(JSON.parse(bodyText(requests[1]?.body))).toEqual(['ci']);
	const legacy = { owner: 'owner', repo: 'repo', branch: 'main' };
	await raw.rest.repos.updateStatusCheckPotection(legacy);
	await Effect.runPromise(adapter.rest.repos.updateStatusCheckPotection(legacy));
	expect(requests[3]).toEqual(requests[2]);
	expect(warnings).toHaveLength(2);
	expect(warnings[1]).toEqual(warnings[0]);
	expect(hooks).toBe(4);
});

test('defaulted decorated methods use upstream default behavior', async () => {
	const bodies: unknown[] = [];
	const raw = new Octokit({
		request: {
			fetch: async (_url: RequestInfo | URL, init?: RequestInit) => {
				bodies.push(JSON.parse(bodyText(init?.body)));
				return json({});
			},
		},
	});
	const options = {
		url: '/repos/{owner}/{repo}/branches/{branch}/protection/required_status_checks/contexts',
		owner: 'owner',
		repo: 'repo',
		branch: 'main',
		contexts: ['ci'],
	};
	await raw.rest.repos.setStatusCheckContexts.defaults({})(options);
	await Effect.runPromise(fromOctokit(raw).rest.repos.setStatusCheckContexts.defaults({})(options));
	expect(bodies[1]).toEqual(bodies[0]);
});

test('raw binary response and caller options are preserved', async () => {
	const bytes = new Uint8Array([0, 42, 255]);
	const raw = new Octokit({
		request: {
			fetch: async () => new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }),
		},
	});
	const options = { url: '/binary', headers: { accept: 'application/octet-stream' } };
	const copy = structuredClone(options);
	const expected = await raw.request(options);
	const result = await Effect.runPromise(fromOctokit(raw).request(options));
	if (!(result.data instanceof ArrayBuffer) || !(expected.data instanceof ArrayBuffer)) {
		throw new Error('Expected binary response data');
	}
	expect(new Uint8Array(result.data)).toEqual(new Uint8Array(expected.data));
	expect(options).toEqual(copy);
});

test('GraphQL call forms, defaults, hooks and core capability match upstream', async () => {
	const bodies: unknown[] = [];
	let hooks = 0;
	const raw = new Core({
		request: {
			fetch: async (_url: RequestInfo | URL, init?: RequestInit) => {
				bodies.push(JSON.parse(bodyText(init?.body)));
				return json({ data: { viewer: { login: 'test' } } });
			},
		},
	});
	raw.hook.before('request', () => {
		hooks++;
	});
	const graphql = bindGraphql(raw);
	expect('paginate' in graphql).toBe(false);
	const query = 'query ($name: String!) { viewer { login } }';
	const params = { name: 'value', operationName: 'Example' };
	expect(await Effect.runPromise(graphql<{ viewer: { login: string } }>(query, params))).toEqual(
		await raw.graphql(query, params),
	);
	expect(await Effect.runPromise(graphql({ query, ...params }))).toEqual(
		await raw.graphql({ query, ...params }),
	);
	const defaulted = graphql.defaults({ headers: { 'x-example': 'yes' } });
	expect('paginate' in defaulted).toBe(false);
	await Effect.runPromise(defaulted(query, params));
	expect(bodies[0]).toEqual(bodies[1]);
	expect(bodies[2]).toEqual(bodies[3]);
	expect(hooks).toBe(5);
});

test.each(['binder', 'facade'])('GraphQL pagination works through the %s', async (entryPoint) => {
	const query = `
		query PaginateIssues($owner: String!, $repo: String!, $cursor: String) {
			repository(owner: $owner, name: $repo) {
				issues(first: 1, after: $cursor) {
					nodes { id }
					pageInfo { hasNextPage endCursor }
				}
			}
		}
	`;
	expect(validateGitHubQuery(query)).toEqual([]);
	const parameters = { owner: 'example', repo: 'project' };
	const cursors: unknown[] = [];
	const raw = new Octokit({
		throttle: { enabled: false },
		request: {
			fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
				const body = JSON.parse(bodyText(init?.body));
				expect(body.query).toBe(query);
				expect(body.variables).toMatchObject(parameters);
				const cursor: unknown = body.variables?.cursor;
				cursors.push(cursor);
				const first = cursor === undefined;
				return json({
					data: {
						repository: {
							issues: {
								nodes: [{ id: first ? 'first' : 'second' }],
								pageInfo: { hasNextPage: first, endCursor: 'next' },
							},
						},
					},
				});
			},
		},
	});
	const receivers: unknown[] = [];
	const paginator = new Proxy(raw.graphql.paginate, {
		apply(target, receiver, args) {
			receivers.push(receiver);
			return Reflect.apply(target, receiver, args);
		},
	});
	paginator.iterator = new Proxy(raw.graphql.paginate.iterator, {
		apply(target, receiver, args) {
			receivers.push(receiver);
			return Reflect.apply(target, receiver, args);
		},
	});
	raw.graphql.paginate = paginator;
	const graphql = entryPoint === 'binder' ? bindGraphql(raw) : fromOctokit(raw).graphql;
	type Result = { repository: { issues: { nodes: Array<{ id: string }> } } };
	const pages = await Effect.runPromise(
		Stream.runCollect(graphql.paginate.iterator<Result>(query, parameters)),
	);
	expect(pages.map((page) => page.repository.issues.nodes)).toEqual([[{ id: 'first' }], [{ id: 'second' }]]);
	const merged = await Effect.runPromise(graphql.paginate<Result>(query, parameters));
	expect(merged.repository.issues.nodes).toEqual([{ id: 'first' }, { id: 'second' }]);
	expect(cursors).toEqual([undefined, 'next', undefined, 'next']);
	expect(receivers).toHaveLength(2);
	expect(receivers[0]).toBe(raw.graphql.paginate);
	expect(receivers[1]).toBe(raw.graphql);
});

test('a GraphQL function with a non-callable pagination iterator retains only its core methods', async () => {
	const raw = new Core({ request: { fetch: async () => json({ data: { viewer: { login: 'core' } } }) } });
	const graphql = Object.assign(raw.graphql, { paginate: Object.assign(() => ({}), { iterator: 0 }) });
	const adapted = fromOctokit({ graphql }).graphql;
	expect('paginate' in adapted).toBe(false);
	expect(await Effect.runPromise(adapted<{ viewer: { login: string } }>('{ viewer { login } }'))).toEqual({
		viewer: { login: 'core' },
	});
});

test('configured custom authentication is lazy and uses its original request hook', async () => {
	let authentications = 0;
	let hooks = 0;
	const authStrategy = () =>
		Object.assign(
			async (options: unknown) => {
				authentications++;
				return { type: 'custom', options };
			},
			{
				hook: async (request: (options: unknown) => Promise<unknown>, options: unknown) => {
					hooks++;
					return request(options);
				},
			},
		);
	const raw = new Octokit({ authStrategy, request: { fetch: async () => json({ ok: true }) } });
	const adapter = fromOctokit(raw);
	const effect = adapter.auth({ audience: 'installation' });
	expect(authentications).toBe(0);
	expect(await Effect.runPromise(effect)).toEqual({ type: 'custom', options: { audience: 'installation' } });
	await Effect.runPromise(adapter.request('GET /user'));
	expect(authentications).toBe(1);
	expect(hooks).toBe(1);
});

test('upload host and custom fetch with request hook match upstream', async () => {
	const calls: Array<{ url: string; headers: Headers }> = [];
	const raw = new Octokit({
		request: {
			fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
				calls.push({ url: requestUrl(url).href, headers: new Headers(init?.headers) });
				return json({});
			},
		},
	});
	raw.hook.before('request', (options) => {
		options.headers['x-hook'] = 'hooked';
	});
	const args = { owner: 'owner', repo: 'repo', release_id: 42, name: 'artifact.bin', data: 'content' };
	await raw.rest.repos.uploadReleaseAsset(args);
	await Effect.runPromise(fromOctokit(raw).rest.repos.uploadReleaseAsset(args));
	expect(calls[1]?.url).toEqual(calls[0]?.url);
	expect(calls[1]?.url).toStartWith('https://uploads.github.com/');
	expect(calls[1]?.headers.get('x-hook')).toBe('hooked');
});

test('HEAD and conditional 304 retain upstream response behavior', async () => {
	const raw = new Octokit({
		request: {
			fetch: async (_url: RequestInfo | URL, init?: RequestInit) =>
				init?.method === 'HEAD' ? new Response(null, { status: 204 }) : new Response(null, { status: 304 }),
		},
	});
	const upstream = await raw.request('HEAD /user');
	const adapted = await Effect.runPromise(fromOctokit(raw).request('HEAD /user'));
	expect(adapted).toEqual(upstream);
	const failure = await Effect.runPromise(Effect.flip(fromOctokit(raw).request('GET /user')));
	expect(failure._tag).toBe('HttpError');
	if (failure._tag === 'HttpError') expect(failure.status).toBe(304);
});

test('GraphQL partial data and error details survive HTTP 200 failures', async () => {
	const raw = new Octokit({
		request: {
			fetch: async () =>
				new Response(
					JSON.stringify({
						data: { viewer: null },
						errors: [{ message: 'denied', path: ['viewer'], extensions: { code: 'FORBIDDEN' } }],
					}),
					{ status: 200, headers: { 'content-type': 'application/json', 'x-request-id': 'example' } },
				),
		},
	});
	const failure = await Effect.runPromise(
		Effect.flip(fromOctokit(raw).graphql<{ viewer: { login: string } }>('{ viewer { login } }')),
	);
	expect(failure._tag).toBe('GraphqlError');
	if (failure._tag === 'GraphqlError') {
		expect(failure.data).toEqual({ viewer: null });
		expect(failure.errors).toEqual([
			{ message: 'denied', path: ['viewer'], extensions: { code: 'FORBIDDEN' } },
		]);
	}
});

test('the GitHub service executes explicit mutations separately', async () => {
	const query = 'mutation Star($id: ID!) { addStar(input: {starrableId: $id}) { clientMutationId } }';
	const bodies: unknown[] = [];
	const layer = GitHub.layerToken('abc', {
		request: {
			fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
				expect(requestUrl(input).pathname).toBe('/graphql');
				expect(init?.method).toBe('POST');
				bodies.push(JSON.parse(bodyText(init?.body)));
				return json({ data: { addStar: { clientMutationId: 'ok' } } });
			},
		},
	});
	const write = Effect.flatMap(GitHub, (github) =>
		github.graphql<{ addStar: { clientMutationId: string } }>(query, { id: 'repo' }),
	);
	expect(bodies).toHaveLength(0);
	const results = await Effect.runPromise(
		Effect.all([write, write], { concurrency: 'unbounded' }).pipe(Effect.provide(layer)),
	);
	expect(results.map((result) => result.addStar.clientMutationId)).toEqual(['ok', 'ok']);
	expect(bodies).toEqual(Array(2).fill({ query, variables: { id: 'repo' } }));
});
