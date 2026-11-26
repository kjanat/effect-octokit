import { describe, expect, test } from 'bun:test';
import { Cause, Effect, Exit, Fiber } from 'effect';
import { Octokit } from 'octokit';
import {
	cancelled,
	classifyError,
	paginationFailure,
	safeDiagnostic,
	webhookFailure,
} from '../../src/effect/errors/index.ts';
import { operation } from '../../src/effect/execution/index.ts';

describe('operation', () => {
	test('is lazy and runs once per execution', async () => {
		let calls = 0;
		const effect = operation(async () => ++calls);
		expect(calls).toBe(0);
		expect(await Effect.runPromise(effect)).toBe(1);
		expect(await Effect.runPromise(effect)).toBe(2);
	});

	test('caller cancellation aborts transport and settles even if it ignores the signal', async () => {
		const caller = new AbortController();
		let transport: AbortSignal | undefined;
		const running = Effect.runPromiseExit(
			operation((signal) => {
				transport = signal;
				return new Promise<never>(() => {});
			}, caller.signal),
		);
		caller.abort('cancelled');
		const exit = await running;
		expect(transport?.aborted).toBe(true);
		expect(Exit.isFailure(exit)).toBe(true);
	});

	test('an already aborted caller does not start work', async () => {
		const caller = new AbortController();
		caller.abort();
		let calls = 0;
		await Effect.runPromiseExit(operation(async () => ++calls, caller.signal));
		expect(calls).toBe(0);
	});

	test('fiber interruption aborts transport', async () => {
		let transport: AbortSignal | undefined;
		const fiber = Effect.runFork(
			operation((signal) => {
				transport = signal;
				return new Promise<never>(() => {});
			}),
		);
		await Effect.runPromise(Fiber.interrupt(fiber));
		expect(transport?.aborted).toBe(true);
	});
});

test('classifies response evidence and keeps diagnostics safe', () => {
	const cause = {
		response: {
			status: 403,
			headers: { 'X-RateLimit-Remaining': '0', authorization: 'secret' },
			data: 'private',
		},
	};
	const error = classifyError(cause);
	expect(error._tag).toBe('RateLimitError');
	expect(error.originalCause).toBe(cause);
	expect(safeDiagnostic(error)).toEqual({ _tag: 'RateLimitError', status: 403 });
	expect(classifyError({ status: 500, name: 'HttpError', cause: new TypeError('offline') })._tag).toBe(
		'TransportError',
	);
	expect(classifyError(new TypeError('plugin defect'))._tag).toBe('UnknownError');
	const aggregate = new AggregateError([new Error('handler')], 'webhook');
	expect(classifyError(aggregate)._tag).toBe('UnknownError');
	expect(webhookFailure(aggregate, 'delivery').originalCause).toBe(aggregate);
	expect(paginationFailure(aggregate, 'graphql').originalCause).toBe(aggregate);
	expect(
		classifyError({ name: 'GraphqlResponseError', errors: [], data: { partial: true }, headers: {} })._tag,
	).toBe('GraphqlError');
});

test('rate limit headers require safe decimal integers', () => {
	for (const value of ['0xf', '1e3', '1.5', '-1', '9007199254740992', '']) {
		expect(classifyError({ response: { status: 403, headers: { 'retry-after': value } } })._tag).toBe(
			'HttpError',
		);
	}
	const error = classifyError({ response: { status: 403, headers: { 'retry-after': ' 15 ' } } });
	expect(error._tag).toBe('RateLimitError');
	if (error._tag === 'RateLimitError') expect(error.retryAfter).toBe(15);
	const malformed = classifyError({
		response: { status: 429, headers: { 'x-ratelimit-reset': '1e3', 'x-ratelimit-remaining': '0xf' } },
	});
	if (malformed._tag !== 'RateLimitError') throw new Error('expected rate limit');
	expect(malformed.reset).toBeUndefined();
	expect(malformed.remaining).toBeUndefined();
});

test('uninspectable rejections settle with their original cause', async () => {
	const cause = new Proxy(
		{},
		{
			get() {
				throw new Error('getter');
			},
		},
	);
	const result = await Effect.runPromise(Effect.flip(operation(() => Promise.reject(cause))));
	expect(result._tag).toBe('UnknownError');
	expect(result.originalCause).toBe(cause);
});

test('SDK failures and cancellation render without sensitive fields', async () => {
	const secret = 'sensitive-value';
	const sdk = new Octokit({
		request: {
			fetch: async () =>
				new Response(JSON.stringify({ message: secret, errors: [{ message: secret }], data: { secret } }), {
					status: 403,
					headers: { 'content-type': 'application/json', 'x-private': secret },
				}),
		},
	});
	const graphql = new Octokit({
		request: {
			fetch: async () =>
				new Response(JSON.stringify({ errors: [{ message: secret }], data: { secret } }), {
					status: 200,
					headers: { 'content-type': 'application/json', 'x-private': secret },
				}),
		},
	});
	const transport = new Octokit({
		retry: { enabled: false },
		request: {
			fetch: async () => {
				throw new TypeError(secret);
			},
		},
	});
	for (const [thunk, tag] of [
		[() => sdk.request('GET /user'), 'HttpError'],
		[() => graphql.graphql<{ viewer: { login: string } }>('{ viewer { login } }'), 'GraphqlError'],
		[() => transport.request('GET /user'), 'TransportError'],
	] as const) {
		const failure = await Effect.runPromise(
			Effect.flip(
				operation(async () => {
					await thunk();
				}),
			),
		);
		expect(failure._tag).toBe(tag);
		expect(JSON.stringify(failure)).not.toContain(secret);
		expect(Cause.pretty(Cause.fail(failure))).not.toContain(secret);
		expect(failure.originalCause).toBeDefined();
	}
	expect(JSON.stringify(cancelled(secret))).toBe('{"_tag":"Cancelled"}');
});
