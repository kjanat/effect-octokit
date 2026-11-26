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
) => operation(() => methods.verifyWithFallback(secret, payload, signature, additionalSecrets));

/** Wrap the supplied instance without changing its verification or dispatch behavior. */
export const fromWebhooks = <T>(raw: Webhooks<T>) => ({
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
	on: <N extends EmitterWebhookEventName, E, R>(
		names: N | N[],
		handler: (event: EmitterWebhookEvent<N> & T) => Effect.Effect<unknown, E, R>,
	) =>
		subscribe((callback) => {
			raw.on(names, callback);
			return () => raw.removeListener(names, callback);
		}, handler),
	onAny: <E, R>(handler: (event: EmitterWebhookEvent & T) => Effect.Effect<unknown, E, R>) =>
		subscribe((callback) => {
			const listener = callback as (event: EmitterWebhookEvent) => Promise<void>;
			raw.onAny(listener);
			return () => raw.removeListener('*', listener);
		}, handler),
	onError: <E, R>(handler: (event: WebhookEventHandlerError<T>) => Effect.Effect<unknown, E, R>) =>
		subscribe((callback) => {
			raw.onError(callback);
			// The runtime supports the error key although its public type omits it.
			return () =>
				(raw.removeListener as unknown as (key: string, listener: typeof callback) => void)(
					'error',
					callback,
				);
		}, handler),
});

/** Adapt a standalone dispatcher created by createEventHandler. */
export interface EventHandlerAdapter<T> {
	readonly raw: ReturnType<typeof createEventHandler<T>>;
	readonly on: ReturnType<typeof fromWebhooks<T>>['on'];
	readonly onAny: ReturnType<typeof fromWebhooks<T>>['onAny'];
	readonly onError: ReturnType<typeof fromWebhooks<T>>['onError'];
	readonly receive: (
		event: Parameters<ReturnType<typeof createEventHandler<T>>['receive']>[0],
	) => Effect.Effect<void, OctokitError>;
}

export const fromEventHandler = <T>(
	raw: ReturnType<typeof createEventHandler<T>>,
): EventHandlerAdapter<T> => {
	// Both dispatcher implementations share these listener methods at runtime.
	const listeners = fromWebhooks(raw as unknown as Webhooks<T>);
	return {
		raw,
		on: listeners.on,
		onAny: listeners.onAny,
		onError: listeners.onError,
		receive: (event: Parameters<typeof raw.receive>[0]) =>
			operation(() => raw.receive(event)).pipe(
				Effect.mapError((error) =>
					error._tag === 'Cancelled'
						? error
						: webhookFailure(error.originalCause, 'id' in event ? event.id : event.event?.id),
				),
			),
	};
};

export type WebhookOptions<T = unknown> = Omit<ConstructorParameters<typeof Webhooks<T>>[0], 'secret'> & {
	secret: Secret;
};
export function makeWebhooks<T = unknown>(options: WebhookOptions<T>) {
	return Effect.try({
		try: () => fromWebhooks(new Webhooks<T>({ ...options, secret: secretValue(options.secret) })),
		catch: classifyError,
	});
}
