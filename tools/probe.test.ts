import { Octokit } from '@octokit/core';
import { paginateRest } from '@octokit/plugin-paginate-rest';
import { restEndpointMethods } from '@octokit/plugin-rest-endpoint-methods';
import { Effect, Fiber } from 'effect';
import assert from 'node:assert/strict';
import test from 'node:test';

import { Octokit as Umbrella } from 'octokit';

const Standalone = Octokit.plugin(restEndpointMethods, paginateRest);
for (const name of ['umbrella', 'standalone']) {
	test(`request and REST iterator signal propagation with ${name}`, async () => {
		const signal = new AbortController().signal;
		const seen: (AbortSignal | null | undefined)[] = [];

		const options = {
			retry: { enabled: false },
			throttle: { enabled: false },
			request: {
				fetch: async (url: string, init: RequestInit) => {
					seen.push(init.signal);
					const headers: Record<string, string> = { 'content-type': 'application/json' };
					if (!new URL(url).searchParams.has('page')) {
						headers.link = '<https://api.github.com/repos/o/r/pulls?page=2>; rel="next"';
					}
					return new Response('[]', { headers });
				},
			},
		};
		const profile =
			name === 'umbrella'
				? { kind: 'umbrella' as const, client: new Umbrella(options) }
				: { kind: 'standalone' as const, client: new Standalone(options) };
		const params = { owner: 'o', repo: 'r', request: { signal } };
		const route = 'GET /repos/{owner}/{repo}/pulls';
		await profile.client.request(route, params);
		assert.deepEqual(seen.splice(0), [signal]);

		async function drain(pages: AsyncIterable<{ data: unknown }>) {
			for await (const page of pages) {
				assert.deepEqual(page.data, []);
			}
			return seen.splice(0).map((actual) => actual === signal);
		}

		// The two SDK releases declare incompatible overloads. Narrow the client before calling either.
		const [plain, bound] =
			profile.kind === 'umbrella'
				? [
						profile.client.paginate.iterator(route, params),
						profile.client.paginate.iterator(profile.client.rest.pulls.list.defaults(params)),
					]
				: [
						profile.client.paginate.iterator(route, params),
						profile.client.paginate.iterator(profile.client.rest.pulls.list.defaults(params)),
					];
		assert.deepEqual(await drain(plain), [false, false]);
		assert.deepEqual(await drain(bound), [true, true]);
	});
}

test('a cold Effect request passes fiber interruption to fetch', { timeout: 5000 }, async () => {
	const entered = Promise.withResolvers<AbortSignal>();
	let calls = 0;
	const client = new Octokit({
		request: {
			fetch: (_url: string, { signal }: RequestInit) => {
				assert.ok(signal);
				calls++;
				entered.resolve(signal);
				return new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () => reject(signal.reason), { once: true });
				});
			},
		},
	});
	const operation = Effect.tryPromise({
		try: (signal) => client.request('GET /user', { request: { signal } }),
		catch: (error) => error,
	});
	assert.equal(calls, 0);
	const fiber = Effect.runFork(operation);
	try {
		const signal = await entered.promise;
		assert.equal(signal.aborted, false);
		await Effect.runPromise(Fiber.interrupt(fiber));
		assert.equal(signal.aborted, true);
		assert.equal(calls, 1);
	} finally {
		await Effect.runPromise(Fiber.interrupt(fiber));
	}
});
