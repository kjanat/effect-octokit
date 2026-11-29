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

export type CallbackAuth<E, R> = {
	readonly authentication: Effect.Effect<Types['Authentication'], E | OctokitError, R>;
	/** @deprecated Yield authentication directly. */
	readonly authenticate: () => Effect.Effect<Types['Authentication'], E | OctokitError, R>;
	layer(options?: ClientOptions): Layer.Layer<GitHub, OctokitError, R>;
};

export function createCallbackAuth<E, R>(options: { callback: Callback<E, R> }): CallbackAuth<E, R>;
export function createCallbackAuth(options: LegacyOptions): SDKAuth & CallbackAuth<never, never>;
export function createCallbackAuth<E, R>(options: { callback: Callback<E, R> } | LegacyOptions) {
	const token = Effect.try({
		try: (): Effect.Effect<string | undefined, E | OctokitError, R> => {
			const value = options.callback();
			return Effect.isEffect(value)
				? Effect.map(value, (credential) => (credential === undefined ? undefined : secretValue(credential)))
				: operation(async () => value);
		},
		catch: classifyError,
	}).pipe(Effect.flatten);
	const authentication: Effect.Effect<Types['Authentication'], E | OctokitError, R> = token.pipe(
		Effect.flatMap((value) => operation(() => sdkCallbackAuth({ callback: () => value })())),
	);
	const layer = (options?: ClientOptions): Layer.Layer<GitHub, OctokitError, R> =>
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
					auth: () => authentication.pipe(Effect.provideContext(context), Effect.mapError(classifyError)),
				};
			}),
		);
	const legacyAuth = sdkCallbackAuth({
		callback: () => {
			const credential = options.callback();
			if (Effect.isEffect(credential))
				throw new TypeError('Authenticate an Effect callback through authentication or layer');
			return credential;
		},
	});
	return Object.assign(legacyAuth, {
		authentication,
		authenticate: () => authentication,
		layer,
	});
}
