import { expect, test } from 'bun:test';
import { Effect, Struct } from 'effect';
import { Octokit } from 'octokit';
import { fromOctokit } from '../../src/index.ts';
import { bindRest } from '../../src/octokit/rest/index.ts';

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
	const namespace = {
		describe(label: string) {
			receivers.push(this);
			return `described ${label}`;
		},
	};
	const rest = bindRest({ rest: { helpers: namespace } });
	expect(await Effect.runPromise(rest.helpers.describe('owner'))).toBe('described owner');
	expect(receivers).toEqual([namespace]);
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
