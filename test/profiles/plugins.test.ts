import { expect, expectTypeOf, test } from 'bun:test';
import { Octokit as ActionOctokit } from '@octokit/action';
import { Octokit } from '@octokit/core';
import {
	composeCreateOrUpdateTextFile as compose,
	createOrUpdateTextFile as plugin,
} from '@octokit/plugin-create-or-update-text-file';
import { enterpriseCloud } from '@octokit/plugin-enterprise-cloud';
import * as enterpriseServer from '@octokit/plugin-enterprise-server';
import { enterpriseServer313, enterpriseServer316 } from '@octokit/plugin-enterprise-server';
import { Octokit as RestOctokit } from '@octokit/rest';
import { Effect, Struct } from 'effect';
import { Octokit as FullOctokit, RequestError } from 'octokit';
import type { OctokitError } from '../../src/index.ts';
import {
	composeCreateOrUpdateTextFile,
	createOrUpdateTextFile,
	extend,
	fromOctokit,
} from '../../src/index.ts';
import { bindEnterprise } from '../../src/octokit/plugins/index.ts';
import { requestUrl } from '../../tools/fixtures/request.ts';

test('extensions retain the concrete client and execute lazily', async () => {
	const calls: string[] = [];
	const Custom = Octokit.plugin(() => ({
		custom: {
			lookup: async (id: number) => {
				calls.push(String(id));
				return id;
			},
		},
	}));
	const client = new Custom();
	const api = extend(client, (raw, { operation }) => ({
		lookup: (id: number) => operation(() => raw.custom.lookup(id)),
	}));
	const result = api.lookup(42);
	expect(calls).toEqual([]);
	expect(await Effect.runPromise(result)).toBe(42);
	expect(calls).toEqual(['42']);
});

test('official text plugin and composition preserve callbacks and hooks', async () => {
	const events: string[] = [];
	const Client = Octokit.plugin(plugin);
	const client = new Client({
		request: {
			fetch: async (request: Request | string | URL, init?: RequestInit) => {
				const method = init?.method ?? (request instanceof Request ? request.method : 'GET');
				events.push(`fetch ${method}`);
				return new Response(JSON.stringify({ content: 'aGVsbG8=', sha: 'abc', type: 'file' }), {
					status: 200,
					headers: { 'content-type': 'application/json' },
				});
			},
		},
	});
	client.hook.wrap('request', async (request, options) => {
		events.push('before');
		const response = await request(options);
		events.push('after');
		return response;
	});
	const options = {
		owner: 'owner',
		repo: 'repo',
		path: 'file',
		message: 'message',
		content: async ({ content }: { content: string | null }) => content,
	};
	const effect = createOrUpdateTextFile(client)(options);
	expect(events).toEqual([]);
	expect((await Effect.runPromise(effect)).updated).toBe(false);
	expect(events).toEqual(['before', 'fetch GET', 'after']);
	events.length = 0;
	expect((await Effect.runPromise(composeCreateOrUpdateTextFile(compose, client)(options))).updated).toBe(
		false,
	);
	expect(events).toEqual(['before', 'fetch GET', 'after']);
});

test('text plugin creates and updates using its original callback contract', async () => {
	const methods: string[] = [];
	let exists = false;
	const Client = Octokit.plugin(plugin);
	const client = new Client({
		request: {
			fetch: async (_url: string | URL | Request, init?: RequestInit) => {
				const method = init?.method ?? 'GET';
				methods.push(method);
				if (method === 'GET' && !exists) {
					return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
				}
				const data =
					method === 'GET' ? { content: 'b2xk', sha: 'abc', type: 'file' } : { content: {}, commit: {} };
				return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
			},
		},
	});
	const inputs: unknown[] = [];
	const options = {
		owner: 'a',
		repo: 'b',
		path: 'file',
		message: 'change',
		content: async (value: unknown) => {
			inputs.push(value);
			return 'new';
		},
	};
	const create = await Effect.runPromise(createOrUpdateTextFile(client)(options));
	exists = true;
	const update = await Effect.runPromise(createOrUpdateTextFile(client)(options));
	expect(create.updated).toBe(true);
	expect(update.updated).toBe(true);
	expect(inputs).toEqual([
		{ exists: false, content: null },
		{ exists: true, content: 'old' },
	]);
	expect(methods).toEqual(['GET', 'PUT', 'GET', 'PUT']);
});

test('enterprise bundles only appear on clients that install them', () => {
	const core = new Octokit();
	const cloud = new (Octokit.plugin(enterpriseCloud))();
	const server = new (Octokit.plugin(enterpriseServer316))({ baseUrl: 'https://github.example/api/v3' });
	expect(Object.keys(cloud).length).toBeGreaterThan(Object.keys(core).length);
	expect(Object.keys(server).length).toBeGreaterThan(Object.keys(core).length);
});

test('every official Enterprise profile passes metadata validation', () => {
	const plugins = { enterpriseCloud, ...enterpriseServer };
	for (const profile of Struct.keys(plugins)) {
		const client = new (Octokit.plugin(plugins[profile]))();
		expect(Object.keys(bindEnterprise(client, profile)).length).toBeGreaterThan(0);
	}
});

test('named Enterprise profiles reject missing request helpers', () => {
	const raw = new (Octokit.plugin(enterpriseServer316))();
	Object.defineProperty(raw.repos.get, 'defaults', { value: undefined });
	expect(() => bindEnterprise(raw, 'enterpriseServer316')).toThrow('not installed');
});

test('legacy and enterprise bindings call the installed methods', async () => {
	const urls: string[] = [];
	const fetch = async (url: string | URL | Request) => {
		urls.push(requestUrl(url).href);
		return Response.json({ full_name: 'a/b' });
	};
	const legacy = new RestOctokit({ request: { fetch } });
	const parameters = { owner: 'a', repo: 'b' };
	const repos = fromOctokit(legacy).repos;
	expect(repos).toBeDefined();
	if (!repos) throw new Error('legacy repos not installed');
	await Effect.runPromise(repos.get(parameters));
	const typedRepos = bindEnterprise(legacy, ['repos']).repos;
	expect(typedRepos.get.defaults(parameters).endpoint.DEFAULTS).toMatchObject(parameters);
	const typedRepo = await Effect.runPromise(typedRepos.get(parameters));
	expect(typedRepo.data.full_name).toBe('a/b');
	const Server = Octokit.plugin(enterpriseServer316);
	const server = new Server({ baseUrl: 'https://github.example/api/v3', request: { fetch } });
	const enterprise = bindEnterprise(server, ['repos']);
	const typedEnterprise = bindEnterprise(server, 'enterpriseServer316');
	expect(Object.keys(enterprise)).toEqual(['repos']);
	expectTypeOf(enterprise.repos.get).toEqualTypeOf<
		(...args: unknown[]) => Effect.Effect<unknown, OctokitError>
	>();
	expectTypeOf(enterprise.repos.get).not.toHaveProperty('endpoint');
	expectTypeOf(enterprise.repos.get).not.toHaveProperty('defaults');
	expect(await Effect.runPromise(enterprise.repos.get(parameters))).toMatchObject({
		status: 200,
		data: { full_name: 'a/b' },
	});
	expect(typedEnterprise).toHaveProperty('issues');
	const get = typedEnterprise.repos.get;
	expect(get.endpoint.DEFAULTS.baseUrl).toBe('https://github.example/api/v3');
	expect(get.defaults(parameters).endpoint.DEFAULTS).toMatchObject(parameters);
	const response = await Effect.runPromise(get(parameters));
	expect(response.status).toBe(200);
	expect(response.data.full_name).toBe('a/b');
	expect(urls).toEqual([
		'https://api.github.com/repos/a/b',
		'https://api.github.com/repos/a/b',
		'https://github.example/api/v3/repos/a/b',
		'https://github.example/api/v3/repos/a/b',
	]);
	expect(() => bindEnterprise(new Octokit(), 'enterpriseServer315')).toThrow();
	expect(() => bindEnterprise(new (Octokit.plugin(enterpriseServer313))(), 'enterpriseServer314')).toThrow();
	const clientWithoutRepos: { repos?: object; request: unknown } = new Octokit();
	expect(() => bindEnterprise(clientWithoutRepos, ['repos'])).toThrow();
});

test('legacy aliases follow replaced REST namespaces while saved wrappers retain their methods', async () => {
	const urls: string[] = [];
	const raw = new RestOctokit({
		request: {
			fetch: async (url: string | URL | Request) => {
				urls.push(requestUrl(url).href);
				return Response.json({ full_name: 'a/b' });
			},
		},
	});
	const adapted = fromOctokit(raw);
	const saved = adapted.repos;
	expect(saved).toBe(adapted.rest.repos);
	expect(Reflect.set(adapted, 'repos', saved)).toBe(false);
	const replacement = new RestOctokit({
		baseUrl: 'https://replacement.example',
		request: raw.request.endpoint.DEFAULTS.request,
	});
	raw.repos = replacement.repos;
	raw.rest.repos = replacement.rest.repos;
	expect(adapted.repos).toBe(adapted.rest.repos);
	expect(adapted.repos).not.toBe(saved);
	const parameters = { owner: 'a', repo: 'b' };
	if (!saved) throw new Error('legacy repos not installed');
	await Effect.runPromise(saved.get(parameters));
	await Effect.runPromise(adapted.rest.repos.get(parameters));
	expect(urls).toEqual(['https://api.github.com/repos/a/b', 'https://replacement.example/repos/a/b']);
});

test('explicit Enterprise namespaces lift ordinary methods with their own signatures', async () => {
	const client = {
		custom: {
			prefix: 'project',
			async lookup(id: number) {
				return `${this.prefix}/${String(id)}`;
			},
			count(ids: readonly number[]) {
				return ids.length;
			},
		},
		ignored: {},
	};
	const bound = bindEnterprise(client, ['custom']);
	expect(Object.keys(bound)).toEqual(['custom']);
	expectTypeOf(bound.custom.prefix).toEqualTypeOf<string>();
	expect(bound.custom.prefix).toBe('project');
	expectTypeOf(bound.custom.lookup).not.toHaveProperty('endpoint');
	expectTypeOf(bound.custom.lookup).not.toHaveProperty('defaults');
	expect(bound.custom.lookup).not.toHaveProperty('endpoint');
	expect(bound.custom.lookup).not.toHaveProperty('defaults');
	expect(await Effect.runPromise(bound.custom.lookup(42))).toBe('project/42');
	expect(await Effect.runPromise(bound.custom.count([1, 2]))).toBe(2);
});

test('retry helper annotates the original error without sending a request', () => {
	const client = new FullOctokit({ retry: { enabled: false } });
	const error = new RequestError('failure', 500, { request: { method: 'GET', url: '/test', headers: {} } });
	const result = fromOctokit(client).retry.retryRequest(error, 2, 3);
	expect(result).toBe(error);
	expect(result.request.request).toEqual({ retries: 2, retryAfter: 3 });
});

test('Actions client retains legacy REST and a supplied transport', async () => {
	const urls: string[] = [];
	const client = new ActionOctokit({
		authStrategy: undefined,
		auth: 'test-token',
		baseUrl: 'https://actions.example/api/v3',
		request: {
			fetch: async (url: string | URL | Request) => {
				urls.push(requestUrl(url).href);
				return new Response('{}', { headers: { 'content-type': 'application/json' } });
			},
		},
	});
	const repos = fromOctokit(client).repos;
	if (!repos) throw new Error('Actions legacy repos not installed');
	await Effect.runPromise(repos.get({ owner: 'a', repo: 'b' }));
	expect(urls).toEqual(['https://actions.example/api/v3/repos/a/b']);
	expect(typeof client.paginate.iterator).toBe('function');
});
