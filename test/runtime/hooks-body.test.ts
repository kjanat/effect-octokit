import { expect, test } from 'bun:test';
import { Context, Data, Effect, Fiber, Stream } from 'effect';
import { Octokit } from 'octokit';
import { bodyStream } from '../../src/effect/body.ts';
import { register } from '../../src/effect/callbacks/index.ts';
import { fromOctokit, makeGitHub } from '../../src/index.ts';

class HandlerFailure extends Data.TaggedError('HandlerFailure')<{ message: string }> {}

class Label extends Context.Service<Label, string>()('test/Label') {}

test('facade hook calls forward named request options and responses for plain and Effect methods', async () => {
	const raw = new Octokit();
	const { hook } = fromOctokit(raw);
	const options = {
		...raw.request.endpoint.DEFAULTS,
		operationName: '',
		query: '',
		url: '/user',
		request: {},
	};
	const makeResponse = (url: string, label: string) => ({
		url,
		data: { label },
		status: 200,
		headers: {},
	});
	const expected = makeResponse(options.url, 'plain');
	const direct = await Effect.runPromise(
		hook(
			'request',
			(passed, signal) => {
				expect(signal).toBeInstanceOf(AbortSignal);
				expect(passed.url).toBe(options.url);
				return makeResponse(passed.url, 'plain');
			},
			options,
		),
	);
	expect(direct).toEqual(expected);
	const result = await Effect.runPromise(
		hook(
			['request'],
			(passed, signal) =>
				Effect.map(Label, (label) => {
					expect(signal.aborted).toBe(false);
					return makeResponse(passed.url, label);
				}),
			options,
		).pipe(Effect.provideService(Label, 'effect')),
	);
	expect(result).toEqual(makeResponse(options.url, 'effect'));
});

test('scoped hooks capture services, preserve results, and remove only their own callback', async () => {
	const octokit = new Octokit();
	const calls: string[] = [];
	const program = Effect.gen(function* () {
		yield* register(
			(callback: (options: unknown) => Promise<void>) => {
				octokit.hook.before('example', callback);
				return () => octokit.hook.remove('example', callback);
			},
			(options) =>
				Effect.gen(function* () {
					calls.push(`${yield* Label}:${String(options)}`);
				}),
		).pipe(Effect.provideService(Label, 'A'));
		yield* Effect.scoped(
			Effect.gen(function* () {
				yield* register(
					(callback: (options: unknown) => Promise<void>) => {
						octokit.hook.before('example', callback);
						return () => octokit.hook.remove('example', callback);
					},
					(options) =>
						Effect.gen(function* () {
							calls.push(`${yield* Label}:${String(options)}`);
						}),
				).pipe(Effect.provideService(Label, 'B'));
				expect(yield* Effect.promise(() => octokit.hook('example', async () => 42, 'one'))).toBe(42);
			}),
		);
		yield* Effect.promise(() => octokit.hook('example', async () => 42, 'two'));
	});
	await Effect.runPromise(Effect.scoped(program));
	await octokit.hook('example', async () => 42, 'three');
	expect(calls).toEqual(['B:one', 'A:one', 'A:two']);
});

test('body stream cancels and releases its reader when consumption stops', async () => {
	let cancelled = false;
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new Uint8Array([1]));
		},
		cancel() {
			cancelled = true;
		},
	});
	const chunks = await Effect.runPromise(Stream.runCollect(Stream.take(bodyStream(body), 1)));
	expect(Array.from(chunks, (chunk) => Array.from(chunk))).toEqual([[1]]);
	expect(cancelled).toBe(true);
	expect(body.locked).toBe(false);
});

test('hook facade preserves wrap short circuits and error recovery', async () => {
	const { bindHook } = await import('../../src/octokit/hooks.ts');
	const octokit = new Octokit();
	const hook = bindHook(octokit);
	let invoked = 0;
	await Effect.runPromise(
		Effect.scoped(
			Effect.gen(function* () {
				yield* hook.wrap('example', () => Effect.succeed('short'));
				expect(
					yield* hook(
						'example',
						async () => {
							invoked++;
							return 'original';
						},
						{},
					),
				).toBe('short');
			}),
		),
	);
	expect(invoked).toBe(0);
	await Effect.runPromise(
		Effect.scoped(
			Effect.gen(function* () {
				yield* hook.error('example', () => Effect.succeed('recovered'));
				expect(
					yield* hook(
						'example',
						async (): Promise<string> => {
							throw new Error('failure');
						},
						{},
					),
				).toBe('recovered');
			}),
		),
	);
});

test('direct hook calls preserve the upstream receiver and caller cancellation', async () => {
	const raw = new Octokit();
	let receiver: unknown;
	raw.hook = new Proxy(raw.hook, {
		apply(target, thisArg, args) {
			receiver = thisArg;
			return Reflect.apply(target, thisArg, args);
		},
	});
	const controller = new AbortController();
	let signal: AbortSignal | undefined;
	const running = Effect.runPromiseExit(
		fromOctokit(raw).hook(
			'custom',
			(_options, passedSignal) => {
				signal = passedSignal;
				return new Promise<never>(() => {});
			},
			{},
			controller.signal,
		),
	);
	await new Promise<void>((resolve) => setTimeout(resolve, 0));
	controller.abort();
	await running;
	expect(receiver).toBe(raw);
	expect(signal?.aborted).toBe(true);
});

test('Effect hook methods inherit invocation services and participate in error recovery', async () => {
	const { bindHook } = await import('../../src/octokit/hooks.ts');
	const hook = bindHook(new Octokit());
	let seen = '';
	const method = () =>
		Effect.gen(function* () {
			seen = yield* Label;
			return yield* new HandlerFailure({ message: 'method failed' });
		});
	const result = await Effect.runPromise(
		Effect.scoped(
			Effect.gen(function* () {
				yield* hook.error('custom', () => Effect.succeed('recovered'));
				return yield* hook('custom', method, {});
			}),
		).pipe(Effect.provideService(Label, 'invocation')),
	);
	expect(seen).toBe('invocation');
	expect(result).toBe('recovered');
});

test('hook invocation is cold, follows the hook chain, and passes an abort signal', async () => {
	const { bindHook } = await import('../../src/octokit/hooks.ts');
	const raw = new Octokit();
	const hook = bindHook(raw);
	const names = ['first', 'second'];
	const calls: string[] = [];
	let signal: AbortSignal | undefined;
	raw.hook.before('first', () => {
		calls.push('before');
	});
	const task = hook(
		names,
		(_options, currentSignal) => {
			calls.push('method');
			signal = currentSignal;
			return new Promise<never>(() => {});
		},
		{},
	);
	expect(calls).toEqual([]);
	const fiber = Effect.runFork(task);
	await new Promise<void>((resolve) => setTimeout(resolve, 0));
	expect(calls).toEqual(['before', 'method']);
	expect(names).toEqual(['first', 'second']);
	await Effect.runPromise(Fiber.interrupt(fiber));
	expect(signal?.aborted).toBe(true);
});

test.each([404, 429])('delegating wrap continuations retain the original HTTP %i error', async (status) => {
	const failure = await Effect.runPromise(
		Effect.gen(function* () {
			const client = yield* makeGitHub({
				retry: { enabled: false },
				throttle: { enabled: false },
				request: {
					fetch: async () =>
						Response.json({ message: 'failure' }, { status, headers: { 'x-github-request-id': 'hook' } }),
				},
			});
			yield* client.hook.wrap('request', (next, options) => next(options));
			yield* client.hook.wrap('request', (next, options) => next(options).pipe(Effect.withSpan('wrapped')));
			return yield* client.request('GET /user').pipe(Effect.flip);
		}).pipe(Effect.scoped),
	);
	expect(failure._tag).toBe(status === 429 ? 'RateLimitError' : 'HttpError');
	if (failure._tag === 'RateLimitError' || failure._tag === 'HttpError') {
		expect(failure.requestId).toBe('hook');
		expect(failure.originalCause).toBeInstanceOf(Error);
		expect(failure.status).toBe(status);
	}
});
