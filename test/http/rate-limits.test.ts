import { expect, test } from 'bun:test';
import { Clock, Effect, Fiber } from 'effect';
import { HttpClientRequest } from 'effect/http';
import { TestClock } from 'effect/testing';
import { GitHubError, makeGitHub, safeDiagnostic } from '../../src/index.ts';
import { boundedErrorBody } from '../../src/transport.ts';

const failureFor = (status: number, headers: Record<string, string> = {}, message = '') =>
	Effect.gen(function* () {
		const github = yield* makeGitHub({
			fetch: async () => Response.json({ message }, { status, headers }),
		});
		return yield* Effect.flip(github.raw('GET /user'));
	});

test('primary limits use the later of the reset and Retry-After against the Effect clock', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			yield* TestClock.adjust('1 second');
			const headers = { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '7' };
			for (const status of [403, 429]) {
				const error = yield* failureFor(status, headers);
				expect(error.kind).toBe('PrimaryRateLimit');
				expect(error.isRetryable).toBe(true);
				expect(error.retryAfterMs).toBe(6000);
				expect((yield* failureFor(status, { ...headers, 'retry-after': '9' })).retryAfterMs).toBe(9000);
				expect((yield* failureFor(status, { ...headers, 'x-ratelimit-reset': 'invalid' })).retryAfterMs).toBe(
					60_000,
				);
			}
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('secondary limits honor delay seconds and otherwise wait a minute', async () => {
	for (const [status, seconds, message, delay] of [
		[403, '5', '', 5000],
		[429, '0', '', 0],
		[429, undefined, '', 60_000],
		[403, undefined, 'Exceeded secondary rate limit', 60_000],
		[403, undefined, 'abuse detection', 60_000],
		[403, '-1', '', 60_000],
		[429, '9007199254740991', '', 60_000],
	] as const) {
		const error = await Effect.runPromise(
			failureFor(status, seconds === undefined ? {} : { 'retry-after': seconds }, message),
		);
		expect(error.kind).toBe('SecondaryRateLimit');
		expect(error.isRetryable).toBe(true);
		expect(error.retryAfterMs).toBe(delay);
	}
});

test('permission failures and ordinary client errors are terminal', async () => {
	for (const status of [401, 403, 404, 422]) {
		const error = await Effect.runPromise(failureFor(status, { 'x-ratelimit-remaining': '42' }));
		expect(error.kind).toBe(status === 403 ? 'PermissionDenied' : 'Http');
		expect(error.isRetryable).toBe(false);
		expect(error.retryAfterMs).toBeUndefined();
	}
});

test('transient transport and server failures expose a retry delay', async () => {
	const github = await Effect.runPromise(
		makeGitHub({
			fetch: async () => {
				throw Error('private');
			},
		}),
	);
	const error = await Effect.runPromise(Effect.flip(github.raw('GET /user')));
	expect(error.kind).toBe('Transport');
	expect(error.retryAfterMs).toBe(1000);
	expect((await Effect.runPromise(failureFor(503, { 'retry-after': '2' }))).retryAfterMs).toBe(2000);
	expect((await Effect.runPromise(failureFor(500))).retryAfterMs).toBe(1000);
	expect(new GitHubError({ message: 'invalid' }).kind).toBe('Other');
});

test('a workflow can checkpoint a safe plain projection of the error', async () => {
	const error = await Effect.runPromise(
		failureFor(429, { 'retry-after': '2', 'x-github-request-id': 'id', 'set-cookie': 'private' }, 'private'),
	);
	expect(structuredClone(error.toWorkflowFailure())).toEqual({
		_tag: 'GitHubError',
		status: 429,
		requestId: 'id',
		kind: 'SecondaryRateLimit',
		isRetryable: true,
		retryAfterMs: 2000,
	});
	const local = new GitHubError({ message: 'private', cause: Symbol(), data: () => 'private' });
	expect(structuredClone(local.toWorkflowFailure())).toEqual({
		...safeDiagnostic(local),
		kind: 'Other',
		isRetryable: false,
		retryAfterMs: undefined,
	});
});

test('automatic read retries respect reset times and back off after repeated secondary limits', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			let calls = 0;
			const github = yield* makeGitHub({
				retries: 3,
				fetch: async () => {
					calls++;
					if (calls === 1)
						return new Response(null, {
							status: 403,
							headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '3' },
						});
					return new Response(null, { status: 429 });
				},
			});
			const work = yield* Effect.forkChild(Effect.flip(github.raw('HEAD /user')), { startImmediately: true });
			yield* TestClock.adjust('2999 millis');
			expect(calls).toBe(1);
			yield* TestClock.adjust('1 millis');
			expect(calls).toBe(2);
			yield* TestClock.adjust('120 seconds');
			expect(calls).toBe(3);
			yield* TestClock.adjust('240 seconds');
			expect((yield* Fiber.join(work)).kind).toBe('SecondaryRateLimit');
			expect(calls).toBe(4);
			yield* Effect.flip(github.raw('POST /user'));
			expect(calls).toBe(5);
			expect(yield* Clock.currentTimeMillis).toBe(363_000);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('a hook that turns a read into a write prevents retries on that attempt', async () => {
	const methods: string[] = [];
	const github = await Effect.runPromise(
		makeGitHub({
			retries: 1,
			beforeRequest: (request) => Effect.succeed(HttpClientRequest.make('POST')(request.url)),
			fetch: async (_, init) => {
				methods.push(init.method ?? '');
				return new Response(null, { status: 503, headers: { 'retry-after': '0' } });
			},
		}),
	);
	const error = await Effect.runPromise(Effect.flip(github.raw('GET /example')));
	expect(error.isRetryable).toBe(true);
	expect(methods).toEqual(['POST']);
});

test('elapsed resets use increasing fallback delays for the client and Workflow', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const headers = { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1' };
			yield* TestClock.adjust('1 second');
			let calls = 0;
			const github = yield* makeGitHub({
				retries: 2,
				fetch: async () => {
					calls++;
					return new Response(null, { status: 403, headers });
				},
			});
			const work = yield* Effect.forkChild(Effect.flip(github.raw('GET /user')), { startImmediately: true });
			yield* TestClock.adjust('59999 millis');
			expect(calls).toBe(1);
			yield* TestClock.adjust('120 seconds');
			expect(calls).toBe(2);
			yield* TestClock.adjust('1 millis');
			const error = yield* Fiber.join(work);
			expect(calls).toBe(3);
			expect(error.toWorkflowFailure().retryAfterMs).toBe(60_000);
			expect(error.toWorkflowFailure(2).retryAfterMs).toBe(120_000);
			const explicit = yield* failureFor(429, { ...headers, 'retry-after': '3' });
			expect(explicit.toWorkflowFailure(2).retryAfterMs).toBe(3000);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('truncated 403 diagnostics distinguish rate limits from unrelated fields', async () => {
	for (const [message, kind] of [
		['Exceeded secondary rate limit', 'SecondaryRateLimit'],
		['Abuse detection triggered', 'SecondaryRateLimit'],
		['Forbidden', 'PermissionDenied'],
	] as const) {
		const body = JSON.stringify({ message, detail: 'secondary rate limit', padding: 'x'.repeat(100) });
		const github = await Effect.runPromise(
			makeGitHub({
				decodeErrorBody: boundedErrorBody({ maxBytes: 64 }),
				fetch: async () => new Response(body, { status: 403 }),
			}),
		);
		const error = await Effect.runPromise(Effect.flip(github.raw('GET /user')));
		expect(error.data).toBe(body.slice(0, 64));
		expect(error.kind).toBe(kind);
		expect(error.isRetryable).toBe(kind === 'SecondaryRateLimit');
	}
});

test('bounded 403 classification reads only the top-level message, in any order', async () => {
	for (const [prefix, limited] of [
		['{"documentation_url":"https://example.org","message":"Exceeded secondary rate limit"', true],
		[String.raw`{"errors":[{"message":"denied"}],"message":"secondary\u0020rate limit"`, true],
		[String.raw`{"detail":"} \"message\":","message":"abuse detection"`, true],
		['{"errors":[{"message":"secondary rate limit"}],"message":"Forbidden"', false],
		['{"detail":"secondary rate limit","message":"Forbidden"', false],
		['{"detail":{"message":"abuse detection"}', false],
	] as const) {
		const github = await Effect.runPromise(
			makeGitHub({
				decodeErrorBody: boundedErrorBody({ maxBytes: 128 }),
				fetch: async () => new Response(`${prefix},"padding":"${'x'.repeat(160)}"}`, { status: 403 }),
			}),
		);
		const error = await Effect.runPromise(Effect.flip(github.raw('GET /user')));
		expect(error.kind).toBe(limited ? 'SecondaryRateLimit' : 'PermissionDenied');
		expect(error.isRetryable).toBe(limited);
	}
});

test('retry delays stay within the scheduler range', () => {
	const error = new GitHubError({ message: 'busy', status: 429, retryable: true });
	for (const attempt of [0, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER]) {
		const expected = attempt === Number.MAX_SAFE_INTEGER ? 2147483647 : 60000;
		expect(error.retryDelayMs(attempt)).toBe(expected);
		expect(error.toWorkflowFailure(attempt).retryAfterMs).toBe(expected);
	}
});

test('a Retry-After beyond one timer survives projection and automatic scheduling', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const headers = { 'retry-after': '2147484' };
			const error = yield* failureFor(429, headers);
			expect(error.toWorkflowFailure().retryAfterMs).toBe(2147484000);
			let calls = 0;
			const github = yield* makeGitHub({
				retries: 1,
				fetch: async () => {
					calls++;
					return new Response(null, { status: 429, headers });
				},
			});
			const work = yield* Effect.forkChild(Effect.flip(github.raw('GET /user')), { startImmediately: true });
			yield* TestClock.adjust(2147483999);
			expect(calls).toBe(1);
			yield* TestClock.adjust(1);
			yield* Fiber.join(work);
			expect(calls).toBe(2);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});
