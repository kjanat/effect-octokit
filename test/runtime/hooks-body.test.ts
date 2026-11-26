import { expect, test } from 'bun:test';
import { Context, Effect, Stream } from 'effect';
import { Octokit } from 'octokit';
import { bodyStream } from '../../src/effect/body.ts';
import { register } from '../../src/effect/callbacks/index.ts';

class Label extends Context.Service<Label, string>()('test/Label') {}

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
					yield* Effect.promise(() =>
						hook(
							'example',
							async () => {
								invoked++;
								return 'original';
							},
							{},
						),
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
					yield* Effect.promise(() =>
						hook(
							'example',
							async () => {
								throw new Error('failure');
							},
							{},
						),
					),
				).toBe('recovered');
			}),
		),
	);
});
