import type { Types } from '@octokit/auth-callback';
import { createCallbackAuth as sdkCallbackAuth } from '@octokit/auth-callback';
import type { EndpointOptions, RequestInterface, RequestParameters, Route } from '@octokit/types';
import { Effect, Layer } from 'effect';
import type { Secret } from '../../effect/credentials.ts';
import { secretValue } from '../../effect/credentials.ts';
import type { OctokitError } from '../../effect/errors/index.ts';
import { classifyError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';
import type { GitHubOptions } from '../../index.ts';
import { GitHub, makeGitHub } from '../../index.ts';
import { requestSignal } from '../client/index.ts';

type SDKAuth = ReturnType<typeof sdkCallbackAuth>;
type Callback<E, R> = () => Effect.Effect<Secret | undefined, E, R>;
type LegacyOptions = Parameters<typeof sdkCallbackAuth>[0];
type ClientOptions = Omit<NonNullable<GitHubOptions>, 'auth' | 'authStrategy'>;

export interface CallbackAuth<E, R> {
	authenticate(): Effect.Effect<Types['Authentication'], E | OctokitError, R>;
	layer(options?: ClientOptions): Layer.Layer<GitHub, OctokitError, R>;
}

export function createCallbackAuth<E, R>(options: { callback: Callback<E, R> }): CallbackAuth<E, R>;
export function createCallbackAuth(options: LegacyOptions): SDKAuth & CallbackAuth<never, never>;
export function createCallbackAuth<E, R>(options: { callback: Callback<E, R> } | LegacyOptions) {
	const token = Effect.try({ try: () => options.callback(), catch: classifyError }).pipe(
		Effect.flatMap((value): Effect.Effect<string | undefined, E | OctokitError, R> =>
			Effect.isEffect(value)
				? Effect.map(value, (credential) => (credential === undefined ? undefined : secretValue(credential)))
				: operation(async () => value),
		),
	);
	const authenticate = () =>
		token.pipe(Effect.flatMap((value) => operation(() => sdkCallbackAuth({ callback: () => value })())));
	const layer = (options?: ClientOptions) =>
		Layer.effect(
			GitHub,
			Effect.gen(function* () {
				const context = yield* Effect.context<R>();
				const run = Effect.runPromiseWith(context);
				const strategy = () => {
					const auth = sdkCallbackAuth({ callback: () => run(token) });
					const hook = (
						request: RequestInterface,
						route: Route | EndpointOptions,
						parameters?: RequestParameters,
					) => {
						const signal = requestSignal(
							typeof route === 'string' ? parameters : route,
							request.endpoint.DEFAULTS,
						);
						const signed = sdkCallbackAuth({ callback: () => run(token, { signal }) });
						return typeof route === 'string'
							? signed.hook(request, route, parameters)
							: signed.hook(request, route);
					};
					return Object.assign(auth, { hook });
				};
				const client = yield* makeGitHub({ ...options, authStrategy: strategy });
				return {
					...client,
					auth: () => authenticate().pipe(Effect.provideContext(context), Effect.mapError(classifyError)),
				};
			}),
		);
	// Keep the callable SDK authenticator and its hook for existing string / Promise callbacks.
	// Effect callbacks use authenticate() or layer(), which supply their execution context.
	return Object.assign(sdkCallbackAuth(options as LegacyOptions), { authenticate, layer });
}
