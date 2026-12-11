import { expect, test } from 'bun:test';
import { Effect, Struct } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit } from '../../src/index.ts';
import { rawRequest } from '../../src/octokit/client/index.ts';
import { bindRest, bindRestNamespace } from '../../src/octokit/rest/index.ts';
import { requestUrl } from '../../tools/fixtures/request.ts';

test('REST facade preserves the endpoint catalogue and identity', () => {
	const raw = new Octokit();
	const rest = bindRest(raw);
	expect(Object.keys(rest)).toEqual(Object.keys(raw.rest));
	for (const namespace of Struct.keys(raw.rest)) {
		expect(Object.keys(rest[namespace])).toEqual(Object.keys(raw.rest[namespace]));
		expect(rest[namespace]).toBe(rest[namespace]);
	}
	expect(rest.repos.get).toBe(rest.repos.get);
	expect(Reflect.get(rest, 'missing')).toBeUndefined();
	expect(Reflect.get(rest.repos, 'missing')).toBeUndefined();
});

test('REST facade lifts a namespace function that is not an endpoint method', async () => {
	const receivers: unknown[] = [];
	const marker = Symbol('marker');
	const namespace = {
		label: 'configuration',
		describe(label: string) {
			receivers.push(this);
			return `described ${label}`;
		},
		async [marker](left: number, right: number) {
			receivers.push(this);
			return left + right;
		},
	};
	const rest = bindRest({ rest: { helpers: namespace } });
	expect(rest.helpers.label).toBe('configuration');
	expect(await Effect.runPromise(rest.helpers.describe('owner'))).toBe('described owner');
	expect(await Effect.runPromise(rest.helpers[marker](2, 3))).toBe(5);
	expect(receivers).toEqual([namespace, namespace]);
});

test('REST views follow method replacements and wrap frozen namespaces', async () => {
	const raw = { rest: { demo: { read: () => 'first' } } };
	const bound = bindRest(raw);
	const first = bound.demo.read;
	raw.rest.demo.read = () => 'replacement';
	expect(bound.demo.read).not.toBe(first);
	expect(await Effect.runPromise(bound.demo.read())).toBe('replacement');
	raw.rest.demo = Object.freeze({ read: () => 'frozen' });
	Object.freeze(raw.rest);
	expect(Object.keys(bound.demo)).toEqual(['read']);
	expect(await Effect.runPromise(bound.demo.read())).toBe('frozen');
});

test('REST namespace bindings preserve endpoint helpers and no-argument methods', async () => {
	const paths: string[] = [];
	const raw = new Octokit({
		throttle: { enabled: false },
		request: {
			fetch: async (input: RequestInfo | URL) => {
				const { pathname } = requestUrl(input);
				paths.push(pathname);
				return Response.json({ verifiable_password_authentication: true });
			},
		},
	});
	const namespace = bindRestNamespace(raw.rest.meta);
	expect(namespace.get.endpoint).toBe(raw.rest.meta.get.endpoint);
	expect(namespace.get[rawRequest]).toBe(raw.rest.meta.get);
	expect((await Effect.runPromise(namespace.get())).data.verifiable_password_authentication).toBe(true);
	const defaulted = namespace.get.defaults({ url: '/default-meta' });
	expect(defaulted.endpoint.DEFAULTS.url).toBe('/default-meta');
	expect((await Effect.runPromise(defaulted({}))).data).toEqual({ verifiable_password_authentication: true });
	const preserved = namespace.get.defaults({ url: undefined });
	expect(preserved.endpoint.DEFAULTS.url).toBe('/meta');
	expect((await Effect.runPromise(preserved({}))).data).toEqual({ verifiable_password_authentication: true });
	const chained = fromOctokit(raw).request.defaults({ url: '/old' }).defaults({ url: '/new' });
	expect(chained.endpoint.DEFAULTS.url).toBe('/new');
	await Effect.runPromise(chained.defaults({ url: undefined })({}));
	expect(paths).toEqual(['/meta', '/default-meta', '/meta', '/new']);
});

test('REST methods with request-like helpers but no default URL receive their original arguments', async () => {
	const raw = new Octokit();
	const helper = Object.assign((left: number, right: number) => left + right, {
		endpoint: raw.request.endpoint.defaults({ url: undefined }),
		defaults: raw.request.defaults,
	});
	const namespace = bindRestNamespace({ helper });
	expect(await Effect.runPromise(namespace.helper(3, 5))).toBe(8);
	expect('defaults' in namespace.helper).toBe(false);
	expect('endpoint' in namespace.helper).toBe(false);
});

test('an options request without a url in the options or defaults fails before transport', async () => {
	let requests = 0;
	const client = fromOctokit(
		new Octokit({
			request: {
				fetch: async () => {
					requests++;
					return Response.json({});
				},
			},
		}),
	);
	const requestWithoutUrl = client.request.defaults({ url: undefined });
	// @ts-expect-error The URL is required even if an untyped caller omits it.
	const failure = await Effect.runPromise(Effect.flip(requestWithoutUrl({ method: 'GET' })));
	if (failure._tag !== 'UnknownError') throw new Error(`Expected an unknown error, got ${failure._tag}`);
	expect(failure.originalCause).toBeInstanceOf(TypeError);
	expect(requests).toBe(0);
});

test('fromOctokit binds only the capabilities a client object provides', () => {
	const client = fromOctokit({ request: () => Promise.resolve(), rest: { repos: {} } });
	expect('request' in client).toBe(false);
	expect('rest' in client).toBe(true);
	expect('hook' in client).toBe(false);
	expect('graphql' in client).toBe(false);
	expect('paginate' in client).toBe(false);
});

test('defaults lowercase header keys and omit absent options', () => {
	const defaults = fromOctokit(new Octokit())
		.request.defaults({ headers: { 'X-Example': 'old' } })
		.defaults({ headers: { 'x-example': 'new' } }).endpoint.DEFAULTS;
	expect(defaults.headers['x-example']).toBe('new');
	expect(defaults.headers).not.toHaveProperty('X-Example');
	expect(defaults).not.toHaveProperty('marker');
});

test('REST descriptors expose the same wrappers as ordinary reads', () => {
	const read = () => 1;
	const view = bindRestNamespace(
		Object.freeze({
			read,
			get alias() {
				return read;
			},
		}),
	);
	expect(Object.getOwnPropertyDescriptor(view, 'read')?.value).toBe(view.read);
	expect(Object.getOwnPropertyDescriptor(view, 'alias')?.get?.()).toBe(view.alias);
	expect(Reflect.setPrototypeOf(view, null)).toBe(false);
});
