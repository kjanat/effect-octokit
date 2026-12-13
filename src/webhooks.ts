import type { Scope } from 'effect';
import { Data, Effect, Exit, Fiber, Redacted, Schema } from 'effect';
import type { WebhookPayloads } from './generated/endpoints.ts';
import { webhookNames } from './generated/webhook-names.ts';
import type { Secret } from './index.ts';

type EventKey = keyof WebhookPayloads;
type BaseName<K extends string> = K extends `${infer N}.${string}` ? N : K;
type DeliveryName = BaseName<EventKey>;
export type WebhookEventName = EventKey | DeliveryName;
type MatchingKeys<N extends WebhookEventName> = Extract<EventKey, N | `${N}.${string}`>;
export type WebhookEvent<N extends WebhookEventName = WebhookEventName> = {
	[K in MatchingKeys<N>]: {
		readonly id: string;
		readonly name: BaseName<K>;
		readonly payload: WebhookPayloads[K];
	};
}[MatchingKeys<N>];

export interface UncheckedWebhookEvent<N extends WebhookEventName = WebhookEventName> {
	readonly id: string;
	readonly name: BaseName<N>;
	readonly payload: Readonly<Record<string, Schema.Json>>;
}
type Delivery<
	Validated extends boolean,
	N extends WebhookEventName = WebhookEventName,
> = Validated extends true ? WebhookEvent<N> : UncheckedWebhookEvent<N>;
export class WebhookError extends Data.TaggedError('WebhookError')<{
	readonly reason:
		| 'InvalidSecret'
		| 'InvalidSignature'
		| 'InvalidPayload'
		| 'UnknownEvent'
		| 'HandlerFailure'
		| 'CryptoFailure';
	readonly deliveryId?: string;
	readonly children?: readonly unknown[];
}> {}

type Payload = string | Uint8Array;
export interface SignedDelivery {
	readonly id: string;
	readonly name: string;
	readonly payload: Payload;
	readonly signature: string;
	readonly formEncoded?: boolean;
}

const encode = (input: Payload) =>
	typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
const secretValue = (secret: Secret) => (typeof secret === 'string' ? secret : Redacted.value(secret));
const hmacKey = (secret: Secret) =>
	Effect.suspend(() => {
		const value = secretValue(secret);
		if (!value) return Effect.fail(new WebhookError({ reason: 'InvalidSecret' }));
		return Effect.tryPromise({
			try: () =>
				crypto.subtle.importKey('raw', encode(value), { name: 'HMAC', hash: 'SHA-256' }, false, [
					'sign',
					'verify',
				]),
			catch: () => new WebhookError({ reason: 'CryptoFailure' }),
		});
	});
export const sign = Effect.fn('GitHub.Webhooks.sign')(function* (secret: Secret, payload: Payload) {
	const key = yield* hmacKey(secret);
	const signature = yield* Effect.tryPromise({
		try: () => crypto.subtle.sign('HMAC', key, encode(payload)),
		catch: () => new WebhookError({ reason: 'CryptoFailure' }),
	});
	return `sha256=${Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
});
export const verify = Effect.fn('GitHub.Webhooks.verify')(function* (
	secret: Secret,
	payload: Payload,
	signature: string,
) {
	if (!/^sha256=[0-9a-f]{64}$/i.test(signature)) return false;
	const bytes = Uint8Array.from({ length: 32 }, (_, i) =>
		Number.parseInt(signature.slice(7 + 2 * i, 9 + 2 * i), 16),
	);
	const key = yield* hmacKey(secret);
	return yield* Effect.tryPromise({
		try: () => crypto.subtle.verify('HMAC', key, bytes, encode(payload)),
		catch: () => new WebhookError({ reason: 'CryptoFailure' }),
	});
});
export const verifyWithFallback = Effect.fn('GitHub.Webhooks.verifyWithFallback')(function* (
	secret: Secret,
	payload: Payload,
	signature: string,
	additionalSecrets: readonly Secret[] = [],
) {
	const matches = yield* Effect.forEach(
		[secret, ...additionalSecrets],
		(key) => verify(key, payload, signature),
		{ concurrency: 'unbounded' },
	);
	return matches.includes(true);
});

const knownEvents: ReadonlySet<string> = new Set(webhookNames);
function isEventKey(key: string): key is EventKey {
	return knownEvents.has(key);
}
const decodeEnvelope = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.JsonObject));

const parseDelivery = Effect.fnUntraced(function* (event: SignedDelivery, schema: WebhookOptions['schema']) {
	const invalidPayload = () => new WebhookError({ reason: 'InvalidPayload', deliveryId: event.id });
	const text = yield* Effect.try({
		try: () =>
			typeof event.payload === 'string'
				? event.payload
				: new TextDecoder('utf-8', { fatal: true }).decode(event.payload),
		catch: invalidPayload,
	});
	const input = yield* decodeEnvelope(
		event.formEncoded ? new URLSearchParams(text).get('payload') : text,
	).pipe(Effect.mapError(invalidPayload));
	// A repository dispatch carries the caller's custom event type as its action.
	if (event.name === 'repository_dispatch' && (typeof input.action !== 'string' || !input.action))
		return yield* invalidPayload();
	const key =
		event.name !== 'repository_dispatch' && typeof input.action === 'string'
			? `${event.name}.${input.action}`
			: event.name;
	if (event.name.includes('.') || !isEventKey(key))
		return yield* new WebhookError({ reason: 'UnknownEvent', deliveryId: event.id });
	const payload = schema
		? yield* Schema.decodeEffect(schema(key))(input).pipe(Effect.mapError(invalidPayload))
		: input;
	// The schema key pairs the event header with the decoded action.
	return { id: event.id, name: event.name, payload } as WebhookEvent | UncheckedWebhookEvent;
});

type Listener<A> = (event: A) => Effect.Effect<Exit.Exit<unknown, unknown>>;
function subscriptions<A>() {
	const handlers = new Set<Listener<A>>();
	const register = Effect.fnUntraced(function* <E, R>(handler: (event: A) => Effect.Effect<unknown, E, R>) {
		const scope = yield* Effect.scope;
		const context = yield* Effect.context<R>();
		const listener: Listener<A> = (event) =>
			Effect.gen(function* () {
				const fiber = yield* Effect.suspend(() => handler(event)).pipe(
					Effect.provideContext(context),
					Effect.forkIn(scope),
				);
				return yield* Fiber.join(fiber).pipe(
					Effect.onInterrupt(() => Fiber.interrupt(fiber)),
					Effect.exit,
				);
			});
		yield* Effect.acquireRelease(
			Effect.sync(() => handlers.add(listener)),
			() => Effect.sync(() => handlers.delete(listener)),
		);
	});
	const dispatch = (event: A) =>
		Effect.suspend(() =>
			Effect.forEach([...handlers], (handler) => handler(event), { concurrency: 'unbounded' }),
		).pipe(
			Effect.map((results) => results.flatMap((result) => (Exit.isFailure(result) ? [result.cause] : []))),
		);
	return { register, dispatch };
}

export interface WebhookOptions {
	readonly secret: Secret;
	readonly additionalSecrets?: readonly Secret[];
	readonly schema?: <K extends EventKey>(key: K) => Schema.Decoder<WebhookPayloads[K]>;
}
export interface Webhooks<Validated extends boolean = false> {
	readonly sign: (payload: Payload) => Effect.Effect<string, WebhookError>;
	readonly verify: (payload: Payload, signature: string) => Effect.Effect<boolean, WebhookError>;
	readonly verifyAndParse: (event: SignedDelivery) => Effect.Effect<Delivery<Validated>, WebhookError>;
	readonly verifyAndReceive: (event: SignedDelivery) => Effect.Effect<void, WebhookError>;
	readonly receive: (event: Delivery<Validated>) => Effect.Effect<void, WebhookError>;
	readonly on: <N extends WebhookEventName, E, R>(
		names: N | ReadonlyArray<N>,
		handler: (event: Delivery<Validated, N>) => Effect.Effect<unknown, E, R>,
	) => Effect.Effect<void, never, R | Scope.Scope>;
	readonly onAny: <E, R>(
		handler: (event: Delivery<Validated>) => Effect.Effect<unknown, E, R>,
	) => Effect.Effect<void, never, R | Scope.Scope>;
	readonly onError: <E, R>(
		handler: (event: WebhookError) => Effect.Effect<unknown, E, R>,
	) => Effect.Effect<void, never, R | Scope.Scope>;
}
export const makeWebhooks = Effect.fn('GitHub.makeWebhooks')(function* <Options extends WebhookOptions>(
	options: Options,
) {
	type Validated = Options extends { schema: NonNullable<WebhookOptions['schema']> } ? true : false;
	const { secret, additionalSecrets = [] } = options;
	if ([secret, ...additionalSecrets].some((key) => !secretValue(key)))
		return yield* new WebhookError({ reason: 'InvalidSecret' });
	const events = subscriptions<Delivery<Validated>>();
	const errors = subscriptions<WebhookError>();
	const on = <N extends WebhookEventName, E, R>(
		names: N | ReadonlyArray<N>,
		handler: (event: Delivery<Validated, N>) => Effect.Effect<unknown, E, R>,
	) => {
		const selected = new Set<string>(typeof names === 'string' ? [names] : names);
		return events.register((event) => {
			const action = 'action' in event.payload ? event.payload.action : undefined;
			if (
				!selected.has(event.name) &&
				!(typeof action === 'string' && selected.has(`${event.name}.${action}`))
			)
				return Effect.void;
			return handler(event as Delivery<Validated, N>);
		});
	};
	const receive = Effect.fn('GitHub.Webhooks.receive')(function* (event: Delivery<Validated>) {
		const children = yield* events.dispatch(event);
		if (children.length) {
			const error = new WebhookError({ reason: 'HandlerFailure', deliveryId: event.id, children });
			const failures = yield* errors.dispatch(error);
			return yield* failures.length
				? new WebhookError({
						reason: 'HandlerFailure',
						deliveryId: event.id,
						children: [...children, ...failures],
					})
				: error;
		}
	});
	const verifyAndParse = Effect.fn('GitHub.Webhooks.verifyAndParse')(function* (event: SignedDelivery) {
		const payload = typeof event.payload === 'string' ? event.payload : new Uint8Array(event.payload);
		if (!(yield* verifyWithFallback(secret, payload, event.signature, additionalSecrets)))
			return yield* new WebhookError({ reason: 'InvalidSignature', deliveryId: event.id });
		return (yield* parseDelivery({ ...event, payload }, options.schema)) as Delivery<Validated>;
	});
	const instance: Webhooks<Validated> = {
		sign: (payload: Payload) => sign(secret, payload),
		verify: (payload: Payload, signature: string) =>
			verifyWithFallback(secret, payload, signature, additionalSecrets),
		verifyAndParse,
		receive,
		verifyAndReceive: (event: SignedDelivery) => verifyAndParse(event).pipe(Effect.flatMap(receive)),
		on,
		onAny: events.register,
		onError: errors.register,
	};
	return instance;
});
