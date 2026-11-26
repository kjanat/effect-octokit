import { Octokit } from '@octokit/core';
import { paginateRest } from '@octokit/plugin-paginate-rest';
import { restEndpointMethods } from '@octokit/plugin-rest-endpoint-methods';
import { Effect, Fiber } from 'effect';
import assert from 'node:assert/strict';
import test from 'node:test';

test('request and REST iterator signal propagation across two page fetches', async () => {
	const signal = new AbortController().signal;
	const seen = [];
	const Client = Octokit.plugin(restEndpointMethods, paginateRest);
	const client = new Client({
		request: {
			fetch: async (url, init) => {
				seen.push(init.signal);
				const headers = { 'content-type': 'application/json' };
				if (!new URL(url).searchParams.has('page')) {
					headers.link = '<https://api.github.com/repos/o/r/pulls?page=2>; rel="next"';
				}
				return new Response('[]', { headers });
			},
		},
	});
	const params = { owner: 'o', repo: 'r', request: { signal } };
	const route = 'GET /repos/{owner}/{repo}/pulls';
	await client.request(route, params);
	assert.deepEqual(seen.splice(0), [signal]);

	async function drain(method) {
		for await (const page of client.paginate.iterator(method, params)) {
			assert.deepEqual(page.data, []);
		}
		return seen.splice(0).map(actual => actual === signal);
	}

	// Characterize the pinned SDK. On upstream changes revisit the workaround.
	assert.deepEqual(await drain(route), [false, false]);
	const bound = client.rest.pulls.list.defaults({ request: { signal } });
	assert.deepEqual(await drain(bound), [true, true]);
});

test('a cold Effect request passes fiber interruption to fetch', { timeout: 5000 }, async () => {
	const entered = Promise.withResolvers();
	let calls = 0;
	const client = new Octokit({
		request: {
			fetch: (_url, { signal }) => {
				calls++;
				entered.resolve(signal);
				return new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () => reject(signal.reason), { once: true });
				});
			},
		},
	});
	const operation = Effect.tryPromise({
		try: signal => client.request('GET /user', { request: { signal } }),
		catch: error => error,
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
