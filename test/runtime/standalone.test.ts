import { expect, test } from 'bun:test';
import { Effect } from 'effect';
import { graphql, request, withCustomRequest } from '../../src/octokit/standalone.ts';
import { bodyText } from '../../tools/fixtures/request.ts';

test('standalone request defers execution and retains endpoint defaults', async () => {
	let calls = 0;
	const custom = request.defaults({
		baseUrl: 'https://example.test',
		request: {
			fetch: async () => {
				calls++;
				return new Response(JSON.stringify({ ok: true }), {
					headers: { 'content-type': 'application/json' },
				});
			},
		},
	});
	const url = custom.endpoint('GET /example').url;
	expect(url).toBe('https://example.test/example');
	const result = custom('GET /example');
	expect(calls).toBe(0);
	expect((await Effect.runPromise(result)).data).toEqual({ ok: true });
	expect(calls).toBe(1);
});

test('custom GraphQL uses supplied request and exposes synchronous endpoint', async () => {
	let calls = 0;
	const custom = request.defaults({
		baseUrl: 'https://example.test',
		request: {
			fetch: async (_input: RequestInfo | URL, init?: RequestInit) => {
				calls++;
				expect(JSON.parse(bodyText(init?.body)).query).toContain('viewer');
				return new Response(JSON.stringify({ data: { viewer: { login: 'test' } } }), {
					headers: { 'content-type': 'application/json' },
				});
			},
		},
	});
	const client = withCustomRequest(custom);
	expect(client.endpoint.DEFAULTS.url).toBe('/graphql');
	expect(graphql.endpoint.DEFAULTS.url).toBe('/graphql');
	const query = client<{ viewer: { login: string } }>('query { viewer { login } }');
	expect(calls).toBe(0);
	expect(await Effect.runPromise(query)).toEqual({ viewer: { login: 'test' } });
	expect(calls).toBe(1);
});
