import { expect, test } from 'bun:test';
import assert from 'node:assert/strict';
import { Context, Effect } from 'effect';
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
	const expected = await makeClient().request(options);
	const actual = await Effect.runPromise(fromOctokit(makeClient()).request(options));
	expect(requests[1]).toEqual(requests[0]);
	expect(actual).toEqual(expected);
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
