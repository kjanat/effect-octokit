import type { WebFlowAuthOptions } from '@octokit/auth-oauth-app';
import type {
	AddEventHandler,
	CheckTokenInterface,
	ClientType,
	ClientTypeFromOptions,
	CreateTokenInterface,
	DeleteAuthorizationInterface,
	DeleteTokenInterface,
	GetUserOctokitWithStateInterface,
	GetWebFlowAuthorizationUrlInterface,
	OctokitTypeFromOptions,
	Options,
	RefreshTokenInterface,
	ResetTokenInterface,
	ScopeTokenInterface,
} from '@octokit/oauth-app';
import { OAuthApp as SDKOAuthApp } from '@octokit/oauth-app';
import type { RequestInterface } from '@octokit/types';
import type { Scope } from 'effect';
import { Effect } from 'effect';
import { Octokit } from 'octokit';
import { subscribe } from '../../effect/callbacks/index.ts';
import type { Secret } from '../../effect/credentials.ts';
import { secretValue } from '../../effect/credentials.ts';
import type { OctokitError } from '../../effect/errors/index.ts';
import { classifyError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';
import type { GitHubClient, GitHubOptions } from '../../index.ts';
import { fromOctokit } from '../../index.ts';
import { requestSignal } from '../client/index.ts';

type AsyncMethod<F extends (...args: never[]) => PromiseLike<unknown>> = (
	...args: Parameters<F>
) => Effect.Effect<Awaited<ReturnType<F>>, OctokitError>;

type OAuthAppOptions = Options<ClientType>;
type OAuthEventNames = Parameters<AddEventHandler<OAuthAppOptions>>[0];
type OAuthEventName = Extract<OAuthEventNames, string>;

export type OAuthLike<TOptions extends OAuthAppOptions> = SDKOAuthApp<TOptions>;

type OAuthEvent<TOptions extends OAuthAppOptions> = Parameters<Parameters<AddEventHandler<TOptions>>[1]>[0];
type OAuthEventWithClient<TOptions extends OAuthAppOptions> = Omit<OAuthEvent<TOptions>, 'octokit'> & {
	octokit: GitHubClient<OctokitTypeFromOptions<TOptions>>;
};
type OAuthEventListener = (event: never) => Promise<void>;
const oauthEventListenersByApp = new WeakMap<object, Map<OAuthEventName, Set<OAuthEventListener>>>();

function subscribeOAuth<TOptions extends OAuthAppOptions, E, R>(
	app: OAuthLike<TOptions>,
	names: OAuthEventNames,
	handler: (event: OAuthEventWithClient<TOptions>) => Effect.Effect<unknown, E, R>,
) {
	return subscribe(
		(callback: (event: OAuthEvent<TOptions>) => Promise<void>) => {
			let listenersByEventName = oauthEventListenersByApp.get(app);
			if (!listenersByEventName) {
				listenersByEventName = new Map();
				oauthEventListenersByApp.set(app, listenersByEventName);
			}
			const listenerGroups: Set<OAuthEventListener>[] = [];
			for (const name of new Set(Array.isArray(names) ? names : [names])) {
				let listenerGroup = listenersByEventName.get(name);
				if (!listenerGroup) {
					const listenersOfThisApp = new Set<(event: OAuthEvent<TOptions>) => Promise<void>>();
					app.on(name, async (event) => {
						const results = await Promise.allSettled(
							Array.from(listenersOfThisApp, async (listener) => listener(event)),
						);
						const failures = results.flatMap((result) =>
							result.status === 'rejected' ? [result.reason] : [],
						);
						if (failures.length === 1) throw failures[0];
						if (failures.length > 1) throw new AggregateError(failures, 'OAuth event handlers failed');
					});
					listenersByEventName.set(name, listenersOfThisApp);
					listenerGroup = listenersOfThisApp;
				}
				listenerGroup.add(callback);
				listenerGroups.push(listenerGroup);
			}
			return () => {
				for (const listenerGroup of listenerGroups) listenerGroup.delete(callback);
			};
		},
		(event) => handler({ ...event, octokit: fromOctokit(event.octokit) }),
	);
}

const lift =
	<A extends unknown[], P extends PromiseLike<unknown>>(method: (...args: A) => P) =>
	(...args: A): Effect.Effect<Awaited<P>, OctokitError> =>
		operation(() => Promise.resolve(method(...args)));

type OAuthCreateToken<TOptions extends OAuthAppOptions> = CreateTokenInterface<
	ClientTypeFromOptions<TOptions>
>;
type OAuthCreateTokenOptions<TOptions extends OAuthAppOptions> = (
	Omit<WebFlowAuthOptions, 'type'> | Parameters<OAuthCreateToken<TOptions>>[0]
) & { request?: RequestInterface };

const defer =
	<A extends unknown[], R>(method: (...args: A) => R) =>
	(...args: A) =>
		Effect.sync(() => method(...args));

const liftClient =
	<A extends unknown[], C extends object>(method: (...args: A) => PromiseLike<C>) =>
	(...args: A) =>
		operation(() => method(...args)).pipe(Effect.map(fromOctokit));

type OAuthClientType<TOptions extends OAuthAppOptions> = ClientTypeFromOptions<TOptions>;
type OAuthOctokit<TOptions extends OAuthAppOptions> = OctokitTypeFromOptions<TOptions>;
type WebFlowAuthorizationUrl<TOptions extends OAuthAppOptions> = GetWebFlowAuthorizationUrlInterface<
	OAuthClientType<TOptions>
>;
type UserOctokit<TOptions extends OAuthAppOptions> = GetUserOctokitWithStateInterface<
	OAuthClientType<TOptions>,
	OAuthOctokit<TOptions>
>;

export interface OAuthFacadeOf<TOptions extends OAuthAppOptions> {
	readonly raw: OAuthLike<TOptions>;
	readonly type: OAuthClientType<TOptions>;
	readonly octokit: GitHubClient<OAuthOctokit<TOptions>>;
	readonly on: <E, R>(
		names: OAuthEventNames,
		handler: (event: OAuthEvent<TOptions>) => Effect.Effect<unknown, E, R>,
	) => Effect.Effect<void, never, R>;
	readonly onScoped: <E, R>(
		names: OAuthEventNames,
		handler: (event: OAuthEventWithClient<TOptions>) => Effect.Effect<unknown, E, R>,
	) => Effect.Effect<void, never, R | Scope.Scope>;
	readonly onRaw: AddEventHandler<TOptions>;
	readonly getWebFlowAuthorizationUrl: WebFlowAuthorizationUrl<TOptions>;
	readonly getWebFlowAuthorizationUrlEffect: (
		...args: Parameters<WebFlowAuthorizationUrl<TOptions>>
	) => Effect.Effect<ReturnType<WebFlowAuthorizationUrl<TOptions>>>;
	readonly getUserOctokit: (
		...args: Parameters<UserOctokit<TOptions>>
	) => Effect.Effect<GitHubClient<OAuthOctokit<TOptions>>, OctokitError>;
	readonly createToken: (
		options: OAuthCreateTokenOptions<TOptions>,
	) => Effect.Effect<Awaited<ReturnType<OAuthCreateToken<TOptions>>>, OctokitError>;
	readonly checkToken: AsyncMethod<CheckTokenInterface<OAuthClientType<TOptions>>>;
	readonly resetToken: AsyncMethod<ResetTokenInterface<OAuthClientType<TOptions>>>;
	readonly refreshToken: AsyncMethod<RefreshTokenInterface>;
	readonly scopeToken: AsyncMethod<ScopeTokenInterface>;
	readonly deleteToken: AsyncMethod<DeleteTokenInterface>;
	readonly deleteAuthorization: AsyncMethod<DeleteAuthorizationInterface>;
}

// The request settles after Octokit parses the body and before OAuth emits token.created.
function guardTokenRequest(request: RequestInterface, signal: AbortSignal): RequestInterface {
	return new Proxy(request, {
		async apply(target, receiver, args: unknown[]) {
			signal.throwIfAborted();
			const response: unknown = await Reflect.apply(target, receiver, args);
			signal.throwIfAborted();
			return response;
		},
	});
}

export function fromOAuthApp<TOptions extends OAuthAppOptions>(
	app: OAuthLike<TOptions>,
): OAuthFacadeOf<TOptions> {
	return {
		raw: app,
		type: app.type,
		octokit: fromOctokit(app.octokit),
		on: <E, R>(
			names: OAuthEventNames,
			handler: (event: OAuthEvent<TOptions>) => Effect.Effect<unknown, E, R>,
		) =>
			Effect.gen(function* () {
				const context = yield* Effect.context<R>();
				yield* Effect.sync(() => {
					app.on(names, (event) => Effect.runPromiseWith(context)(Effect.suspend(() => handler(event))));
				});
			}),
		onScoped: <E, R>(
			names: OAuthEventNames,
			handler: (event: OAuthEventWithClient<TOptions>) => Effect.Effect<unknown, E, R>,
		): Effect.Effect<void, never, R | Scope.Scope> => subscribeOAuth(app, names, handler),
		onRaw: app.on,
		getWebFlowAuthorizationUrl: app.getWebFlowAuthorizationUrl,
		getWebFlowAuthorizationUrlEffect: defer(app.getWebFlowAuthorizationUrl),
		getUserOctokit: liftClient(app.getUserOctokit),
		createToken: (options) => {
			const request = options.request;
			if (!request) {
				return operation(() =>
					Promise.resolve('code' in options ? app.createToken(options) : app.createToken(options)),
				);
			}
			const defaults = request.endpoint.DEFAULTS;
			return operation(
				(signal) => {
					const fetch = defaults.request?.fetch ?? globalThis.fetch;
					const transport = request.defaults({
						request: {
							signal,
							fetch: async (...args: Parameters<typeof globalThis.fetch>) => {
								signal.throwIfAborted();
								const response = await fetch(...args);
								signal.throwIfAborted();
								return response;
							},
						},
					});
					// OAuthApp forwards a supplied request to the SDK's user authenticator.
					const settings = { ...options, request: guardTokenRequest(transport, signal) };
					return Promise.resolve('code' in settings ? app.createToken(settings) : app.createToken(settings));
				},
				requestSignal(undefined, defaults),
			);
		},
		checkToken: lift(app.checkToken),
		resetToken: lift(app.resetToken),
		refreshToken: lift(app.refreshToken),
		scopeToken: lift(app.scopeToken),
		deleteToken: lift(app.deleteToken),
		deleteAuthorization: lift(app.deleteAuthorization),
	};
}

type OAuthAppOptionsOf<T> = T extends OAuthLike<infer TOptions> ? TOptions : never;
export type OAuthFacade<T extends object> = OAuthFacadeOf<OAuthAppOptionsOf<T>>;

export { oauthAuthorizationUrl } from '@octokit/oauth-authorization-url';
export { OAuthApp } from 'octokit';
export * as standaloneOAuth from './standalone.ts';

type NativeOptions<C extends ClientType> = { clientType: C; Octokit: typeof Octokit };
export type OAuthOptions<C extends ClientType> = Omit<
	Options<C>,
	'Octokit' | 'clientSecret' | 'clientType'
> & { clientId: string; clientSecret: Secret; clientOptions?: GitHubOptions } & (C extends 'github-app'
		? { clientType: C }
		: { clientType?: C });

export function makeOAuthApp(
	options: OAuthOptions<'github-app'>,
): Effect.Effect<OAuthFacade<SDKOAuthApp<NativeOptions<'github-app'>>>, OctokitError>;
export function makeOAuthApp(
	options: OAuthOptions<'oauth-app'>,
): Effect.Effect<OAuthFacade<SDKOAuthApp<NativeOptions<'oauth-app'>>>, OctokitError>;
export function makeOAuthApp(options: OAuthOptions<'github-app'> | OAuthOptions<'oauth-app'>) {
	return Effect.try({
		try: () => {
			const { clientOptions, clientSecret, ...rest } = options;
			const common = {
				...rest,
				clientSecret: secretValue(clientSecret),
				Octokit: clientOptions ? Octokit.defaults(clientOptions) : Octokit,
			};
			return rest.clientType === 'github-app'
				? fromOAuthApp(new SDKOAuthApp({ ...common, clientType: 'github-app' as const }))
				: fromOAuthApp(new SDKOAuthApp({ ...common, clientType: 'oauth-app' as const }));
		},
		catch: classifyError,
	});
}
