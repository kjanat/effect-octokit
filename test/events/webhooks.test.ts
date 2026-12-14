import { expect, expectTypeOf, spyOn, test } from 'bun:test';
import { Context, Effect, Exit, Redacted, Scope } from 'effect';
import { webhookSchema } from '../../src/rest.ts';
import { makeWebhooks, sign, verify } from '../../src/webhooks.ts';

const ping = { name: 'ping' as const, id: 'delivery', payload: '{"zen":"héllo 🌍"}' };
const run = Effect.runPromise;

test('HMAC uses the published SHA-256 vector and verifies the original bytes with rotating keys', async () => {
	expect(await run(sign("It's a Secret to Everybody", 'Hello, World!'))).toBe(
		'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17',
	);
	const hooks = await run(makeWebhooks({ secret: Redacted.make('new'), additionalSecrets: ['old'] }));
	const signature = await run(sign('old', ping.payload));
	expect(await run(verify('new', ping.payload, signature))).toBe(false);
	expect(await run(hooks.verify(ping.payload, signature))).toBe(true);
	expect(await run(hooks.verifyAndParse({ ...ping, signature }))).toMatchObject({
		payload: { zen: 'héllo 🌍' },
	});
	expect(
		await run(hooks.verifyAndReceive({ ...ping, payload: `${ping.payload} `, signature }).pipe(Effect.flip)),
	).toMatchObject({ reason: 'InvalidSignature' });
	expect(await run(verify('new', ping.payload, 'sha256=no'))).toBe(false);
	expect(await run(makeWebhooks({ secret: '' }).pipe(Effect.flip))).toMatchObject({
		reason: 'InvalidSecret',
	});
});
test('HMAC signs only the payload view and distinguishes invalid tags from invalid secrets', async () => {
	const bytes = new TextEncoder().encode(`[${ping.payload}]`);
	const payload = bytes.subarray(1, bytes.length - 1);
	const signature = await run(sign('secret', payload));
	expect(signature).toBe(await run(sign('secret', ping.payload)));
	expect(await run(verify('secret', payload, signature.toUpperCase()))).toBe(true);
	expect(await run(verify('secret', bytes, signature))).toBe(false);
	expect(await run(verify('secret', payload, `sha256=${'z'.repeat(64)}`))).toBe(false);
	expect(await run(Effect.flip(sign('', payload)))).toMatchObject({ reason: 'InvalidSecret' });
});
test('HMAC provider failures surface as typed errors even during verification', async () => {
	const signature = await run(sign('secret', ping.payload));
	for (const operation of ['importKey', 'sign', 'verify'] as const) {
		const failure = spyOn(crypto.subtle, operation).mockRejectedValueOnce(new Error('provider failed'));
		try {
			const result =
				operation === 'verify'
					? await run(Effect.flip(verify('secret', ping.payload, signature)))
					: await run(Effect.flip(sign('secret', ping.payload)));
			expect(result).toMatchObject({ _tag: 'WebhookError', reason: 'CryptoFailure' });
		} finally {
			failure.mockRestore();
		}
	}
});
test('strict validation uses the declared GitHub action and rejects wrong payload shapes', async () => {
	const hooks = await run(makeWebhooks({ secret: 's', schema: webhookSchema }));
	const parsed = await run(hooks.verifyAndParse({ ...ping, signature: await run(hooks.sign(ping.payload)) }));
	if (parsed.name !== 'ping') throw new Error('Expected ping');
	expectTypeOf(parsed.payload.zen).toEqualTypeOf<string | undefined>();
	expect(parsed.payload.zen).toBe('héllo 🌍');
	await run(
		Effect.scoped(
			hooks.on('issues.opened', (event) => {
				expectTypeOf(event.payload.issue.title).toEqualTypeOf<string>();
				return Effect.void;
			}),
		),
	);
	for (const [name, payload, reason] of [
		['issues', '{"action":"opened"}', 'InvalidPayload'],
		['issues', '{"action":"custom"}', 'UnknownEvent'],
		['repository_dispatch', '{"action":"deploy.preview"}', 'InvalidPayload'],
		['ping', '{', 'InvalidPayload'],
		['unknown', '{}', 'UnknownEvent'],
		['issues.opened', '{}', 'UnknownEvent'],
		['ping', '{"zen":3}', 'InvalidPayload'],
	] as const) {
		const signature = await run(hooks.sign(payload));
		expect(await run(Effect.flip(hooks.verifyAndParse({ id: 'i', name, payload, signature })))).toMatchObject(
			{ reason },
		);
	}
});
test('signed deliveries route custom repository actions and GitHub project and discussion names', async () => {
	const hooks = await run(makeWebhooks({ secret: 's' }));
	const deliveries = [
		['repository_dispatch', 'deploy.preview'],
		['repository_dispatch', 'build'],
		['projects_v2', 'created'],
		['projects_v2_item', 'edited'],
		['projects_v2_status_update', 'deleted'],
		['discussion', 'closed'],
		['discussion', 'reopened'],
	] as const;
	const received: unknown[] = [];
	await run(
		Effect.scoped(
			Effect.gen(function* () {
				yield* hooks.on(
					[
						'repository_dispatch',
						'projects_v2.created',
						'projects_v2_item.edited',
						'projects_v2_status_update.deleted',
						'discussion.closed',
						'discussion.reopened',
					],
					({ name, payload }) => Effect.sync(() => received.push([name, payload.action])),
				);
				for (const [name, action] of deliveries) {
					const payload = JSON.stringify({ action });
					const signature = yield* hooks.sign(payload);
					yield* hooks.verifyAndReceive({ id: 'delivery', name, payload, signature });
				}
			}),
		),
	);
	expect(received).toEqual([...deliveries]);
	for (const [name, payload, reason] of [
		['repository_dispatch', '{}', 'InvalidPayload'],
		['repository_dispatch', '{"action":22}', 'InvalidPayload'],
		['discussion', '{"action":"deploy.preview"}', 'UnknownEvent'],
		['discussions', '{"action":"closed"}', 'UnknownEvent'],
		['project-v2', '{"action":"created"}', 'UnknownEvent'],
	] as const) {
		const signature = await run(hooks.sign(payload));
		expect(await run(Effect.flip(hooks.verifyAndParse({ id: 'i', name, payload, signature })))).toMatchObject(
			{ reason },
		);
	}
});
test('registering scopes capture service context and dispatch once per listener', async () => {
	class Value extends Context.Service<Value, string>()('test/Value') {}
	const hooks = await run(makeWebhooks({ secret: 's' }));
	const a = await run(Scope.make());
	const b = await run(Scope.make());
	const values: string[] = [];
	const listener = hooks.on(['issues', 'issues.opened'], (event) =>
		Effect.gen(function* () {
			expect(event.name).toBe('issues');
			yield* Effect.sleep('1 millis');
			values.push(yield* Value);
		}),
	);
	await run(listener.pipe(Effect.provideService(Value, 'a'), Scope.provide(a)));
	await run(listener.pipe(Effect.provideService(Value, 'b'), Scope.provide(b)));
	await run(hooks.onAny((event) => Effect.sync(() => values.push(event.name))).pipe(Scope.provide(a)));
	const payload = '{"action":"opened"}';
	const delivery = hooks.verifyAndReceive({
		name: 'issues',
		id: 'i',
		payload,
		signature: await run(hooks.sign(payload)),
	});
	await run(delivery);
	expect(values.sort()).toEqual(['a', 'b', 'issues']);
	await run(Scope.close(a, Exit.void));
	values.length = 0;
	await run(delivery);
	expect(values).toEqual(['b']);
	await run(Scope.close(b, Exit.void));
	await run(delivery);
	expect(values).toEqual(['b']);
});
test('dispatch aggregates named, wildcard and error listener failures', async () => {
	const hooks = await run(makeWebhooks({ secret: 's' }));
	await run(
		Effect.scoped(
			Effect.gen(function* () {
				yield* hooks.on('ping', () => Effect.fail('one'));
				yield* hooks.onAny(() => Effect.fail('two'));
				yield* hooks.on('issues', () => Effect.fail('excluded'));
				yield* hooks.onError((error) => {
					expect(error.children).toHaveLength(2);
					return Effect.fail('three');
				});
				const failure = yield* Effect.flip(hooks.receive({ ...ping, payload: {} }));
				expect(failure.children).toHaveLength(3);
				expect(failure.deliveryId).toBe('delivery');
			}),
		),
	);
});
test('closing a registration scope stops active work and settles the delivery', async () => {
	const hooks = await run(makeWebhooks({ secret: 's' }));
	const scope = await run(Scope.make());
	const entered = Promise.withResolvers<void>();
	await run(
		hooks
			.onAny(() => Effect.sync(entered.resolve).pipe(Effect.andThen(Effect.never)))
			.pipe(Scope.provide(scope)),
	);
	const result = run(Effect.flip(hooks.receive({ ...ping, payload: {} })));
	await entered.promise;
	await run(Scope.close(scope, Exit.void));
	expect((await result).reason).toBe('HandlerFailure');
});
