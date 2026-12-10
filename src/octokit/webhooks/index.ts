import { createEventHandler, emitterEventNames, validateEventName, Webhooks } from '@octokit/webhooks';
import type {
	EmitterWebhookEvent,
	EmitterWebhookEventName,
	WebhookEventHandlerError,
} from '@octokit/webhooks/types';
import * as methods from '@octokit/webhooks-methods';
import { Effect } from 'effect';
import { subscribe } from '../../effect/callbacks/index.ts';
import type { Secret } from '../../effect/credentials.ts';
import { secretValue } from '../../effect/credentials.ts';
import type { OctokitError } from '../../effect/errors/index.ts';
import { classifyError, webhookFailure } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';

export type { EmitterWebhookEvent, EmitterWebhookEventName };
export { createEventHandler, emitterEventNames, validateEventName, Webhooks };

export const sign = (secret: string, payload: string) => operation(() => methods.sign(secret, payload));
export const verify = (secret: string, payload: string, signature: string) =>
	operation(() => methods.verify(secret, payload, signature));
export const verifyWithFallback = (
	secret: string,
	payload: string,
	signature: string,
	additionalSecrets?: string[],
): Effect.Effect<boolean, OctokitError> =>
	operation(() => methods.verifyWithFallback(secret, payload, signature, additionalSecrets)).pipe(
		Effect.map((verified: unknown) => verified === true),
	);

type NamedWebhookListener<E extends EmitterWebhookEventName, T> = (
	event: EmitterWebhookEvent<E> & T,
) => unknown;
type WebhookErrorListener<T> = (event: WebhookEventHandlerError<T>) => Promise<void>;

interface WebhookListenerOperations<T> {
	readonly addNamedListener: <E extends EmitterWebhookEventName>(
		names: E | E[],
		listener: NamedWebhookListener<E, T>,
	) => void;
	readonly removeNamedListener: <E extends EmitterWebhookEventName>(
		names: E | E[],
		listener: NamedWebhookListener<E, T>,
	) => void;
	readonly addErrorListener: (listener: WebhookErrorListener<T>) => void;
}

const webhookEventNamesWithoutAction = emitterEventNames.filter((name) => !name.includes('.'));
const errorListenersByDispatcher = new WeakMap<object, Set<(event: never) => Promise<void>>>();

function bindWebhookListeners<T>(dispatcher: object, operations: WebhookListenerOperations<T>) {
	const subscribeToErrors = (listener: WebhookErrorListener<T>) => {
		let errorListeners = errorListenersByDispatcher.get(dispatcher);
		if (!errorListeners) {
			const errorListenersOfThisDispatcher = new Set<WebhookErrorListener<T>>();
			operations.addErrorListener(async (event) => {
				const results = await Promise.allSettled(
					Array.from(errorListenersOfThisDispatcher, async (errorListener) => errorListener(event)),
				);
				const failures = results.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []));
				if (failures.length === 1) throw failures[0];
				if (failures.length > 1) throw new AggregateError(failures, 'Webhook error handlers failed');
			});
			errorListenersByDispatcher.set(dispatcher, errorListenersOfThisDispatcher);
			errorListeners = errorListenersOfThisDispatcher;
		}
		const listenersOfDispatcher = errorListeners;
		listenersOfDispatcher.add(listener);
		return () => {
			listenersOfDispatcher.delete(listener);
		};
	};
	return {
		on: <N extends EmitterWebhookEventName, E, R>(
			names: N | N[],
			handler: (event: EmitterWebhookEvent<N> & T) => Effect.Effect<unknown, E, R>,
		) =>
			subscribe((callback: (event: EmitterWebhookEvent<N> & T) => Promise<void>) => {
				operations.addNamedListener(names, callback);
				return () => operations.removeNamedListener(names, callback);
			}, handler),
		onAny: <E, R>(handler: (event: EmitterWebhookEvent & T) => Effect.Effect<unknown, E, R>) =>
			subscribe((callback: (event: EmitterWebhookEvent & T) => Promise<void>) => {
				operations.addNamedListener(webhookEventNamesWithoutAction, callback);
				return () => operations.removeNamedListener(webhookEventNamesWithoutAction, callback);
			}, handler),
		onError: <E, R>(handler: (event: WebhookEventHandlerError<T>) => Effect.Effect<unknown, E, R>) =>
			subscribe(subscribeToErrors, handler),
	};
}

/** The common dispatcher API in Octokit Webhooks 14.3 and newer 14.x releases. */
export type WebhookDispatcher<T> = Omit<Webhooks<T>, 'verifyAndParse'> &
	Partial<Pick<Webhooks<T>, 'verifyAndParse'>>;

const bindWebhooks = <T>(raw: WebhookDispatcher<T>) => ({
	raw,
	sign: (payload: string) => operation(() => raw.sign(payload)),
	verify: (payload: string, signature: string) => operation(() => raw.verify(payload, signature)),
	receive: (event: Parameters<typeof raw.receive>[0]) =>
		operation(() => raw.receive(event)).pipe(
			Effect.mapError((error) =>
				error._tag === 'Cancelled' ? error : webhookFailure(error.originalCause, event.id),
			),
		),
	verifyAndReceive: (event: Parameters<typeof raw.verifyAndReceive>[0]) =>
		operation(() => raw.verifyAndReceive(event)).pipe(
			Effect.mapError((error) =>
				error._tag === 'Cancelled' ? error : webhookFailure(error.originalCause, event.id),
			),
		),
	...bindWebhookListeners<T>(raw, {
		addNamedListener: (names, listener) => raw.on(names, listener),
		removeNamedListener: (names, listener) => raw.removeListener(names, listener),
		addErrorListener: (listener) => raw.onError(listener),
	}),
});

/** Wrap the supplied instance without changing its verification or dispatch behavior. */
export function fromWebhooks<T>(raw: Webhooks<T>): ReturnType<typeof bindWebhooks<T>> & { raw: Webhooks<T> };
export function fromWebhooks<T>(raw: WebhookDispatcher<T>): ReturnType<typeof bindWebhooks<T>>;
export function fromWebhooks<T>(raw: WebhookDispatcher<T>) {
	return bindWebhooks<T>(raw);
}

type WebhookListeners<T> = ReturnType<typeof bindWebhookListeners<T>>;

/** Adapt a standalone dispatcher created by createEventHandler. */
export interface EventHandlerAdapter<T> {
	readonly raw: ReturnType<typeof createEventHandler<T>>;
	readonly on: WebhookListeners<T>['on'];
	readonly onAny: WebhookListeners<T>['onAny'];
	readonly onError: WebhookListeners<T>['onError'];
	readonly receive: (
		event: Parameters<ReturnType<typeof createEventHandler<T>>['receive']>[0],
	) => Effect.Effect<void, OctokitError>;
}

export const fromEventHandler = <T>(
	raw: ReturnType<typeof createEventHandler<T>>,
): EventHandlerAdapter<T> => ({
	raw,
	...bindWebhookListeners<T>(raw, {
		addNamedListener: (names, listener) => raw.on(names, listener),
		removeNamedListener: (names, listener) => raw.removeListener(names, listener),
		addErrorListener: (listener) => raw.onError(listener),
	}),
	receive: (event: Parameters<typeof raw.receive>[0]) =>
		operation(() => raw.receive(event)).pipe(
			Effect.mapError((error) =>
				error._tag === 'Cancelled'
					? error
					: webhookFailure(error.originalCause, 'id' in event ? event.id : event.event?.id),
			),
		),
});

export type WebhookOptions<T = unknown> = Omit<ConstructorParameters<typeof Webhooks<T>>[0], 'secret'> & {
	secret: Secret;
};
export function makeWebhooks<T = unknown>(options: WebhookOptions<T>) {
	return Effect.try({
		try: () => fromWebhooks<T>(new Webhooks<T>({ ...options, secret: secretValue(options.secret) })),
		catch: classifyError,
	});
}
