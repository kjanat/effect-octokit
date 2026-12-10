import { describe, expect, spyOn, test } from 'bun:test';
import { Context, Data, Effect, Exit, Scope } from 'effect';
import type { EmitterWebhookEvent } from '../../src/octokit/webhooks/index.ts';
import {
	createEventHandler,
	fromEventHandler,
	fromWebhooks,
	verifyWithFallback,
	Webhooks,
} from '../../src/octokit/webhooks/index.ts';

class HandlerFailure extends Data.TaggedError('HandlerFailure')<{ message: string }> {}

class Value extends Context.Service<Value, string>()('test/Value') {}

describe('webhooks', () => {
	test('verifies raw payload, supports secret rotation and rejects invalid deliveries', async () => {
		const hooks = fromWebhooks(new Webhooks({ secret: 'new', additionalSecrets: ['old'] }));
		const old = new Webhooks({ secret: 'old' });
		const payload = '{ "text": "héllo 🌍" }';
		const signature = await old.sign(payload);
		expect((await Effect.runPromise(verifyWithFallback('new', payload, signature, ['old']))) && true).toBe(
			true,
		);
		expect(await Effect.runPromise(hooks.verify(payload, signature))).toBe(false);
		await Effect.runPromise(hooks.verifyAndReceive({ id: '1', name: 'ping', payload, signature }));
		expect(
			(
				await Effect.runPromiseExit(
					hooks.verifyAndReceive({ id: '2', name: 'ping', payload: `${payload} `, signature }),
				)
			)._tag,
		).toBe('Failure');
		const malformed = '{bad';
		expect(
			(
				await Effect.runPromiseExit(
					hooks.verifyAndReceive({
						id: '3',
						name: 'ping',
						payload: malformed,
						signature: await old.sign(malformed),
					}),
				)
			)._tag,
		).toBe('Failure');
	});

	test('captures independent services, awaits handlers, and removes only scoped listeners', async () => {
		const hooks = fromWebhooks(new Webhooks({ secret: 'secret' }));
		const values: string[] = [];
		const a = await Effect.runPromise(Scope.make());
		const b = await Effect.runPromise(Scope.make());
		const register = hooks.on('ping', () =>
			Effect.gen(function* () {
				const value = yield* Value;
				yield* Effect.sleep('5 millis');
				values.push(value);
			}),
		);
		await Effect.runPromise(register.pipe(Effect.provideService(Value, 'a'), Scope.provide(a)));
		await Effect.runPromise(register.pipe(Effect.provideService(Value, 'b'), Scope.provide(b)));
		const payload = '{}';
		const signature = await Effect.runPromise(hooks.sign(payload));
		const event = { id: '1', name: 'ping', payload, signature };
		await Effect.runPromise(hooks.verifyAndReceive(event));
		expect(values.sort()).toEqual(['a', 'b']);
		await Effect.runPromise(Scope.close(a, Exit.void));
		values.length = 0;
		await Effect.runPromise(hooks.verifyAndReceive(event));
		expect(values).toEqual(['b']);
		await Effect.runPromise(Scope.close(b, Exit.void));
	});
});

test('standalone dispatcher passes transformed events and removes its listener', async () => {
	const hooks = fromEventHandler(
		createEventHandler<{ client: string }>({ transform: (event) => ({ ...event, client: 'installation' }) }),
	);
	const values: string[] = [];
	const scope = await Effect.runPromise(Scope.make());
	await Effect.runPromise(
		hooks
			.onAny((event) =>
				Effect.sync(() => {
					values.push(event.client);
				}),
			)
			.pipe(Scope.provide(scope)),
	);
	const event: EmitterWebhookEvent<'ping'> = { id: '1', name: 'ping', payload: {} };
	await Effect.runPromise(hooks.receive(event));
	await Effect.runPromise(Scope.close(scope, Exit.void));
	await Effect.runPromise(hooks.receive(event));
	expect(values).toEqual(['installation']);
});

test('dispatch retains multiple handler failures and removes error listeners', async () => {
	const hooks = fromWebhooks(new Webhooks({ secret: 'secret' }));
	const errors: unknown[] = [];
	const scope = await Effect.runPromise(Scope.make());
	await Effect.runPromise(
		hooks.on('ping', () => new HandlerFailure({ message: 'first' })).pipe(Scope.provide(scope)),
	);
	await Effect.runPromise(
		hooks.onAny(() => new HandlerFailure({ message: 'second' })).pipe(Scope.provide(scope)),
	);
	await Effect.runPromise(
		hooks
			.onError((error) =>
				Effect.sync(() => {
					errors.push(error);
				}),
			)
			.pipe(Scope.provide(scope)),
	);
	const payload = '{}';
	const signature = await Effect.runPromise(hooks.sign(payload));
	const event = { id: 'delivery', name: 'ping', payload, signature };
	const failure = await Effect.runPromise(Effect.flip(hooks.verifyAndReceive(event)));
	expect(failure._tag).toBe('WebhookError');
	if (failure._tag !== 'WebhookError') throw new Error('Expected webhook error');
	expect(failure.deliveryId).toBe('delivery');
	expect(failure.children).toHaveLength(2);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(errors).toHaveLength(1);
	const [firstError] = errors;
	if (!(firstError instanceof AggregateError)) throw new Error('Expected an aggregate webhook error');
	expect(firstError.errors).toHaveLength(2);
	await Effect.runPromise(Scope.close(scope, Exit.void));
	await Effect.runPromise(hooks.verifyAndReceive(event));
	expect(errors).toHaveLength(1);
});

test('closing a scope interrupts an active handler and settles delivery', async () => {
	const hooks = fromWebhooks(new Webhooks({ secret: 'secret' }));
	const scope = await Effect.runPromise(Scope.make());
	const { promise: entered, resolve: started } = Promise.withResolvers<void>();
	await Effect.runPromise(
		hooks
			.on('ping', () => Effect.sync(started).pipe(Effect.andThen(Effect.never)))
			.pipe(Scope.provide(scope)),
	);
	const payload = '{}';
	const signature = await Effect.runPromise(hooks.sign(payload));
	const delivery = Effect.runPromiseExit(
		hooks.verifyAndReceive({ id: '1', name: 'ping', payload, signature }),
	);
	await entered;
	await Effect.runPromise(Scope.close(scope, Exit.void));
	expect((await delivery)._tag).toBe('Failure');
});

test('onAny receives an action event once and stops after its scope closes', async () => {
	const hooks = fromWebhooks(new Webhooks({ secret: 'secret' }));
	const received: string[] = [];
	const scope = await Effect.runPromise(Scope.make());
	await Effect.runPromise(
		hooks
			.onAny((event) =>
				Effect.sync(() => {
					received.push(event.name);
				}),
			)
			.pipe(Scope.provide(scope)),
	);
	const payload = '{"action":"opened"}';
	const signature = await Effect.runPromise(hooks.sign(payload));
	const delivery = { id: 'issue', name: 'issues', payload, signature };
	await Effect.runPromise(hooks.verifyAndReceive(delivery));
	expect(received).toEqual(['issues']);
	await Effect.runPromise(Scope.close(scope, Exit.void));
	await Effect.runPromise(hooks.verifyAndReceive(delivery));
	expect(received).toEqual(['issues']);
});

test('error listeners share one upstream handler that aggregates their failures', async () => {
	const hooks = fromWebhooks(new Webhooks({ secret: 'secret' }));
	const fatalLogs: unknown[][] = [];
	const consoleLog = spyOn(console, 'log').mockImplementation((...values: unknown[]) => {
		fatalLogs.push(values);
	});
	try {
		const first = await Effect.runPromise(Scope.make());
		const second = await Effect.runPromise(Scope.make());
		const seen: string[] = [];
		await Effect.runPromise(
			hooks.on('ping', () => new HandlerFailure({ message: 'handler' })).pipe(Scope.provide(first)),
		);
		await Effect.runPromise(
			hooks
				.onError(() =>
					Effect.sync(() => seen.push('first')).pipe(
						Effect.andThen(new HandlerFailure({ message: 'first listener' })),
					),
				)
				.pipe(Scope.provide(first)),
		);
		await Effect.runPromise(
			hooks
				.onError(() =>
					Effect.sync(() => seen.push('second')).pipe(
						Effect.andThen(new HandlerFailure({ message: 'second listener' })),
					),
				)
				.pipe(Scope.provide(second)),
		);
		const payload = '{}';
		const signature = await Effect.runPromise(hooks.sign(payload));
		const delivery = { id: 'ping', name: 'ping', payload, signature };
		await Effect.runPromise(Effect.flip(hooks.verifyAndReceive(delivery)));
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(seen.sort()).toEqual(['first', 'second']);
		const aggregated = fatalLogs.flat().find((value) => value instanceof AggregateError);
		if (!(aggregated instanceof AggregateError)) throw new Error('Expected aggregated listener failures');
		expect(aggregated.errors).toHaveLength(2);
		await Effect.runPromise(Scope.close(first, Exit.void));
		await Effect.runPromise(
			hooks.on('ping', () => new HandlerFailure({ message: 'handler' })).pipe(Scope.provide(second)),
		);
		seen.length = 0;
		fatalLogs.length = 0;
		await Effect.runPromise(Effect.flip(hooks.verifyAndReceive(delivery)));
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(seen).toEqual(['second']);
		expect(fatalLogs.flat().some((value) => value instanceof AggregateError)).toBe(false);
		expect(fatalLogs.flat().some((value) => value instanceof Error)).toBe(true);
		await Effect.runPromise(Scope.close(second, Exit.void));
	} finally {
		consoleLog.mockRestore();
	}
});

test('error listeners share a raw dispatcher and stay isolated from other dispatchers', async () => {
	const raw = createEventHandler<{ instance: string }>({
		transform: (event) => ({ ...event, instance: 'standalone' }),
	});
	const onError = spyOn(raw, 'onError');
	const standalone = fromEventHandler(raw);
	const secondAdapter = fromEventHandler(raw);
	const hooks = fromWebhooks(
		new Webhooks<{ instance: number }>({
			secret: 'secret',
			transform: (event) => ({ ...event, instance: 42 }),
		}),
	);
	const seen: string[] = [];

	await Effect.runPromise(
		Effect.gen(function* () {
			yield* standalone.on('ping', (event) => new HandlerFailure({ message: event.instance }));
			yield* hooks.on('ping', (event) => new HandlerFailure({ message: String(event.instance) }));
			yield* standalone.onError(({ event }) => Effect.sync(() => seen.push(`outer:${event.id}`)));
			yield* hooks.onError(({ event }) => Effect.sync(() => seen.push(`webhooks:${event.id}`)));

			yield* Effect.scoped(
				Effect.gen(function* () {
					yield* secondAdapter.onError(({ event }) => Effect.sync(() => seen.push(`inner:${event.id}`)));
					yield* Effect.flip(standalone.receive({ id: 'one', name: 'ping', payload: {} }));
					yield* Effect.flip(hooks.receive({ id: 'two', name: 'ping', payload: {} }));
				}),
			);
			yield* Effect.flip(secondAdapter.receive({ id: 'three', name: 'ping', payload: {} }));
		}).pipe(Effect.scoped),
	);

	expect(onError).toHaveBeenCalledTimes(1);
	expect(seen).toEqual(['outer:one', 'inner:one', 'webhooks:two', 'outer:three']);
});
