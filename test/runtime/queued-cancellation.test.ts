import { expect, test } from 'bun:test';
import { Effect, Fiber } from 'effect';
import { Octokit } from 'octokit';
import { bindRequest } from '../../src/octokit/client/index.ts';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('upstream retry invokes a custom fetch again with an aborted signal', async () => {
	let calls = 0;
	let entered!: () => void;
	const first = new Promise<void>((resolve) => {
		entered = resolve;
	});
	const client = new Octokit({
		retry: { retries: 1, retryAfterBaseValue: 150 },
		request: {
			fetch: async () => {
				calls++;
				entered();
				return new Response('{}', {
					status: calls === 1 ? 500 : 200,
					headers: { 'content-type': 'application/json' },
				});
			},
		},
	});
	const controller = new AbortController();
	const running = client.request('GET /user', { request: { signal: controller.signal } });
	await first;
	await delay(50);
	controller.abort();
	await running;
	expect(calls).toBe(2);
});

test('aborting during real retry backoff prevents another transport call', async () => {
	let calls = 0;
	let entered!: () => void;
	const first = new Promise<void>((resolve) => {
		entered = resolve;
	});
	const client = new Octokit({
		retry: { retries: 1, retryAfterBaseValue: 150 },
		request: {
			fetch: async () => {
				calls++;
				entered();
				return new Response('{}', { status: 500, headers: { 'content-type': 'application/json' } });
			},
		},
	});
	const running = Effect.runFork(
		bindRequest(client)('POST /repos/{owner}/{repo}/issues', {
			owner: 'a',
			repo: 'b',
			title: 'example',
		}),
	);
	await first;
	await delay(50);
	await Effect.runPromise(Fiber.interrupt(running));
	await delay(2200);
	expect(calls).toBe(1);
}, 10000);

test('aborting a real throttled write queue prevents the queued transport call', async () => {
	let calls = 0;
	const client = new Octokit({
		retry: { enabled: false },
		request: {
			fetch: async () => {
				calls++;
				return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
			},
		},
	});
	const request = bindRequest(client);
	await Effect.runPromise(
		request('POST /repos/{owner}/{repo}/issues', { owner: 'a', repo: 'b', title: 'one' }),
	);
	const controller = new AbortController();
	const running = Effect.runPromiseExit(
		request('POST /repos/{owner}/{repo}/issues', {
			owner: 'a',
			repo: 'b',
			title: 'two',
			request: { signal: controller.signal },
		}),
	);
	await delay(50);
	controller.abort();
	await running;
	await delay(1200);
	expect(calls).toBe(1);
});
