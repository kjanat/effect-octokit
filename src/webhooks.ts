import type { Scope } from 'effect';
import { Data, Effect, Exit, Fiber, Redacted, Result, Schema } from 'effect';
import { Hex } from 'effect/encoding';
import { importHmacSha256Key, signHmacSha256, verifyHmacSha256 } from 'micro509/crypto';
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

const signaturePrefix = 'sha256=';
const encode = (input: Payload) => (typeof input === 'string' ? new TextEncoder().encode(input) : input);
const secretValue = (secret: Secret) => (typeof secret === 'string' ? secret : Redacted.value(secret));
const hmacKey = Effect.fnUntraced(function* (secret: Secret) {
	const key = yield* Effect.promise(() => importHmacSha256Key(encode(secretValue(secret))));
	if (!key.ok) {
		return yield* new WebhookError({
			reason: key.code === 'key_unsuitable' ? 'InvalidSecret' : 'CryptoFailure',
		});
	}
	return key.value;
});
export const sign = Effect.fn('GitHub.Webhooks.sign')(function* (secret: Secret, payload: Payload) {
	const key = yield* hmacKey(secret);
	const signature = yield* Effect.promise(() => signHmacSha256(key, encode(payload)));
	if (!signature.ok) return yield* new WebhookError({ reason: 'CryptoFailure' });
	return signaturePrefix + Hex.encode(signature.value);
});
export const verify = Effect.fn('GitHub.Webhooks.verify')(function* (
	secret: Secret,
	payload: Payload,
	signature: string,
) {
	if (
		signature.length !== signaturePrefix.length + 64 ||
		!signature.toLowerCase().startsWith(signaturePrefix)
	)
		return false;
	const tag = Hex.decode(signature.slice(signaturePrefix.length));
	if (Result.isFailure(tag)) return false;
	const key = yield* hmacKey(secret);
	const verified = yield* Effect.promise(() => verifyHmacSha256(key, encode(payload), tag.success));
	if (verified.ok) return true;
	if (verified.code === 'tag_mismatch') return false;
	return yield* new WebhookError({ reason: 'CryptoFailure' });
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
