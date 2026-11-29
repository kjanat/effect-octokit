import { expect, test } from 'bun:test';
import { Context, Effect, Predicate, Redacted } from 'effect';
import { GitHub } from '../../src/index.ts';
import { createCallbackAuth } from '../../src/octokit/auth/index-public.ts';

test('requests resolve credentials anew, including anonymous calls', async () => {
	const headers: (string | null)[] = [];
	const tokens = [Redacted.make('one'), undefined, Redacted.make('foo.bar.baz')];
	let reads = 0;
	const auth = createCallbackAuth({ callback: () => Effect.sync(() => tokens[reads++]) });
	const program = Effect.gen(function* () {
		const github = yield* GitHub;
		for (let i = 0; i < 3; i++) yield* github.rest.users.getAuthenticated();
	}).pipe(
		Effect.provide(
			auth.layer({
				throttle: { enabled: false },
				request: {
					fetch: async (_url: string, init: RequestInit) => {
						headers.push(new Headers(init.headers).get('authorization'));
						return Response.json({});
					},
				},
			}),
		),
	);
	expect(reads).toBe(0);
	await Effect.runPromise(program);
	expect(headers).toEqual(['token one', null, 'bearer foo.bar.baz']);
	expect(reads).toBe(3);
});

test('uses the calling environment and retains token provider failures', async () => {
	class Token extends Context.Service<Token, { value: string }>()('test/Token') {}
	const auth = createCallbackAuth({ callback: () => Effect.map(Token, (t) => t.value) });
	for (const value of ['one', 'two']) {
		expect(
			await Effect.runPromise(auth.authenticate().pipe(Effect.provideService(Token, { value }))),
		).toMatchObject({ token: value });
	}
	const failure = { _tag: 'TokenUnavailable' } as const;
	const failed = createCallbackAuth({ callback: () => Effect.fail(failure) });
	expect(await Effect.runPromise(failed.authenticate().pipe(Effect.flip))).toBe(failure);
	let sent = false;
	const result = await Effect.runPromise(
		Effect.gen(function* () {
			const client = yield* GitHub;
			return yield* client.rest.users.getAuthenticated();
		}).pipe(
			Effect.provide(
				failed.layer({
					retry: { enabled: false },
					throttle: { enabled: false },
					request: {
						fetch: async () => {
							sent = true;
							return Response.json({});
						},
					},
				}),
			),
			Effect.flip,
		),
	);
	expect(result.originalCause).toBe(failure);
	expect(sent).toBe(false);
});

test.each(['request', 'auth'] as const)('interrupting %s interrupts a pending token lookup', async (mode) => {
	const started = Promise.withResolvers<void>();
	const stopped = Promise.withResolvers<void>();
	let sends = 0;
	const provider = createCallbackAuth({
		callback: () =>
			Effect.callback<never>(() => {
				started.resolve();
				return Effect.sync(() => stopped.resolve());
			}),
	});
	const program = Effect.gen(function* () {
		const client = yield* GitHub;
		if (mode === 'auth') {
			yield* client.auth();
			return;
		}
		yield* client.rest.users.getAuthenticated();
	}).pipe(
		Effect.provide(
			provider.layer({
				retry: { enabled: false },
				throttle: { enabled: false },
				request: {
					fetch: async () => {
						sends++;
						return Response.json({});
					},
				},
			}),
		),
	);
	const controller = new AbortController();
	const exit = Effect.runPromiseExit(program, { signal: controller.signal });
	await started.promise;
	controller.abort();
	expect((await exit)._tag).toBe('Failure');
	await stopped.promise;
	expect(sends).toBe(0);
});

test('preserves the SDK authenticator for existing Promise callbacks', async () => {
	const strategy = createCallbackAuth({ callback: async () => 'legacy' });
	expect(await strategy()).toMatchObject({ token: 'legacy' });
	expect(await Effect.runPromise(strategy.authenticate())).toMatchObject({ token: 'legacy' });
});

test('the SDK authenticator of an Effect callback refuses to run it outside Effect', async () => {
	const provider = createCallbackAuth({ callback: () => Effect.succeed('effect-token') });
	const sdkAuthenticator: unknown = provider;
	if (!Predicate.isFunction(sdkAuthenticator)) throw Error('expected the SDK authenticator to stay callable');
	let rejection: unknown;
	try {
		await sdkAuthenticator();
	} catch (error) {
		rejection = error;
	}
	expect(rejection).toBeInstanceOf(TypeError);
	expect(rejection).toHaveProperty(
		'message',
		'Authenticate an Effect callback through authentication or layer',
	);
	expect(await Effect.runPromise(provider.authentication)).toMatchObject({ token: 'effect-token' });
});
