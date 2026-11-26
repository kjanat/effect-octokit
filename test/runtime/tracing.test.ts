import { expect, test } from 'bun:test';
import assert from 'node:assert/strict';
import { Effect, Exit, Option, Tracer } from 'effect';
import { Octokit } from 'octokit';
import { traceRequest } from '../../src/effect/tracing/index.ts';
import { fromOctokit } from '../../src/index.ts';

test('records a logical span and one child per actual retry using the configured fetch', async () => {
	const spans: Tracer.NativeSpan[] = [];
	const tracer = Tracer.make({
		span(options) {
			const span = new Tracer.NativeSpan(options);
			spans.push(span);
			return span;
		},
	});
	let calls = 0;
	const raw = new Octokit({
		retry: { retries: 1, retryAfterBaseValue: 0 },
		request: {
			fetch: async () => {
				calls++;
				return new Response(
					JSON.stringify(calls === 1 ? { message: 'secret failure' } : { private: 'secret response' }),
					{
						status: calls === 1 ? 500 : 200,
						headers: { 'content-type': 'application/json' },
					},
				);
			},
		},
	});
	const github = fromOctokit(raw);
	const effect = traceRequest(github, 'rest', (request) =>
		github.rest.repos.get({ owner: 'secret-owner', repo: 'secret-repo', request }),
	);
	expect(calls).toBe(0);
	await Effect.runPromise(Effect.provideService(effect, Tracer.Tracer, tracer));
	expect(calls).toBe(2);
	expect(spans.map((span) => span.name)).toEqual([
		'octokit.operation',
		'octokit.http.attempt',
		'octokit.http.attempt',
	]);
	const [outer, first, second] = spans;
	expect(outer?.attributes.get('family')).toBe('rest');
	expect(outer?.attributes.get('attempts')).toBe(2);
	expect(first?.attributes.get('http.status_code')).toBe(500);
	expect(second?.attributes.get('http.status_code')).toBe(200);
	expect(first?.parent).toEqual(Option.some(outer));
	expect(second?.parent).toEqual(Option.some(outer));
	for (const span of spans) {
		expect(span.status._tag).toBe('Ended');
		expect(JSON.stringify([...span.attributes])).not.toContain('secret');
	}
});

test('uses the per-call fetch over client defaults and preserves request options', async () => {
	const raw = new Octokit({
		request: {
			fetch: async () => {
				throw new Error('default used');
			},
		},
	});
	let calls = 0;
	const controller = new AbortController();
	const options = {
		signal: controller.signal,
		fetch: async () => {
			calls++;
			return new Response('{}', { headers: { 'content-type': 'application/json' } });
		},
	};
	const result = traceRequest(
		raw,
		'request',
		(request) => fromOctokit(raw).request('GET /user', { request }),
		options,
	);
	await Effect.runPromise(result);
	expect(calls).toBe(1);
	expect(options.signal).toBe(controller.signal);
});

test('failure spans do not record transport errors or response data', async () => {
	const spans: Tracer.NativeSpan[] = [];
	const tracer = Tracer.make({
		span(options) {
			const span = new Tracer.NativeSpan(options);
			spans.push(span);
			return span;
		},
	});
	const raw = new Octokit({
		retry: { enabled: false },
		request: {
			fetch: async () => {
				throw new Error('secret-credential');
			},
		},
	});
	const failure = traceRequest(raw, 'request', (request) =>
		fromOctokit(raw).request('GET /user', { request }),
	);
	await Effect.runPromise(Effect.provideService(Effect.exit(failure), Tracer.Tracer, tracer));
	expect(spans).toHaveLength(2);
	for (const span of spans) {
		expect(JSON.stringify([...span.attributes])).not.toContain('secret-credential');
		if (span.status._tag === 'Ended') expect(span.status.exit).toEqual(Exit.succeed(undefined));
	}
});

test('disabled tracing executes requests without registering spans', async () => {
	const spans: Tracer.NativeSpan[] = [];
	const tracer = Tracer.make({
		span(options) {
			const span = new Tracer.NativeSpan(options);
			spans.push(span);
			return span;
		},
	});
	let calls = 0;
	const raw = new Octokit({
		request: {
			fetch: async () => {
				calls++;
				return new Response('{}', { headers: { 'content-type': 'application/json' } });
			},
		},
	});
	const operation = traceRequest(raw, 'request', (request) =>
		fromOctokit(raw).request('GET /user', { request }),
	);
	await Effect.runPromise(
		operation.pipe(Effect.withTracerEnabled(false), Effect.provideService(Tracer.Tracer, tracer)),
	);
	expect(calls).toBe(1);
	expect(spans).toEqual([]);
});

test('attempt spans inherit the parent sampling decision', async () => {
	const spans: Tracer.NativeSpan[] = [];
	const tracer = Tracer.make({
		span(options) {
			const span = new Tracer.NativeSpan(options);
			spans.push(span);
			return span;
		},
	});
	const raw = new Octokit({
		request: { fetch: async () => new Response('{}', { headers: { 'content-type': 'application/json' } }) },
	});
	const operation = traceRequest(raw, 'request', (request) =>
		fromOctokit(raw).request('GET /user', { request }),
	);
	await Effect.runPromise(
		operation.pipe(
			Effect.withSpan('parent', { sampled: false }),
			Effect.provideService(Tracer.Tracer, tracer),
		),
	);
	expect(spans.map((span) => span.sampled)).toEqual([false, false, false]);
});

test('interruption records the logical outcome and aborted transport attempt', async () => {
	const spans: Tracer.NativeSpan[] = [];
	let attemptEnded!: () => void;
	const attemptFinished = new Promise<void>((resolve) => {
		attemptEnded = resolve;
	});
	const tracer = Tracer.make({
		span(options) {
			const span = new Tracer.NativeSpan(options);
			spans.push(span);
			if (options.name === 'octokit.http.attempt') {
				const end = span.end.bind(span);
				span.end = (time, exit) => {
					end(time, exit);
					attemptEnded();
				};
			}
			return span;
		},
	});
	let started!: () => void;
	const startedRequest = new Promise<void>((resolve) => {
		started = resolve;
	});
	const raw = new Octokit({
		retry: { enabled: false },
		request: {
			fetch: (_input: RequestInfo | URL, init?: RequestInit) =>
				new Promise<Response>((_resolve, reject) => {
					started();
					init?.signal?.addEventListener('abort', () => reject(new Error('secret abort reason')), {
						once: true,
					});
				}),
		},
	});
	const operation = traceRequest(raw, 'request', (request) =>
		fromOctokit(raw).request('GET /user', { request }),
	);
	const controller = new AbortController();
	const pending = Effect.runPromise(operation.pipe(Effect.provideService(Tracer.Tracer, tracer)), {
		signal: controller.signal,
	});
	await startedRequest;
	controller.abort();
	await assert.rejects(pending);
	await attemptFinished;
	const [outer, attempt] = spans;
	expect(outer?.attributes.get('outcome')).toBe('interrupted');
	expect(outer?.attributes.get('attempts')).toBe(1);
	expect(attempt?.attributes.get('outcome')).toBe('aborted');
	for (const span of spans) {
		expect(span.status._tag).toBe('Ended');
		expect(JSON.stringify([...span.attributes])).not.toContain('secret');
		if (span.status._tag === 'Ended') expect(span.status.exit).toEqual(Exit.succeed(undefined));
	}
});
