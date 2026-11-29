import type { App } from '@octokit/app';
import type { ClientType, OAuthApp, Options } from '@octokit/oauth-app';
import { OAuthApp as SDKOAuthApp } from '@octokit/oauth-app';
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

type AsyncMethod<F> = F extends {
	(...args: infer A): PromiseLike<infer R>;
	(...args: infer B): PromiseLike<infer S>;
}
	? { (...args: A): Effect.Effect<R, OctokitError>; (...args: B): Effect.Effect<S, OctokitError> }
	: never;

type OAuthLike = OAuthApp | App['oauth'];
type RawEvent<T extends OAuthLike> = Parameters<Parameters<T['on']>[1]>[0];
type Listener = (event: unknown) => Promise<void>;
const listeners = new WeakMap<object, Map<string, Set<Listener>>>();

function subscribeOAuth<T extends OAuthLike, E, R>(
	app: T,
	names: Parameters<T['on']>[0],
	handler: (
		event: Omit<RawEvent<T>, 'octokit'> & { octokit: GitHubClient<RawEvent<T>['octokit']> },
	) => Effect.Effect<unknown, E, R>,
) {
	return subscribe(
		(callback: (event: RawEvent<T>) => Promise<void>) => {
			let events = listeners.get(app);
			if (!events) {
				events = new Map();
				listeners.set(app, events);
			}
			const listener: Listener = (event) => callback(event as RawEvent<T>);
			const groups: Set<Listener>[] = [];
			for (const name of new Set(Array.isArray(names) ? names : [names])) {
				let group = events.get(name);
				if (!group) {
					const handlers = new Set<Listener>();
					app.on(name, async (event) => {
						const results = await Promise.allSettled(Array.from(handlers, async (fn) => fn(event)));
						const failures = results.flatMap((result) =>
							result.status === 'rejected' ? [result.reason] : [],
						);
						if (failures.length === 1) throw failures[0];
						if (failures.length > 1) throw new AggregateError(failures, 'OAuth event handlers failed');
					});
					events.set(name, handlers);
					group = handlers;
				}
				group.add(listener);
				groups.push(group);
			}
			return () => {
				for (const group of groups) group.delete(listener);
			};
		},
		(event) => handler({ ...event, octokit: fromOctokit<RawEvent<T>['octokit']>(event.octokit) }),
	);
}

export type OAuthFacade<T extends OAuthLike> = {
	readonly raw: T;
	type: T['type'];
	octokit: GitHubClient<T['octokit']>;
	on: <E, R>(
		names: Parameters<T['on']>[0],
		handler: (event: Parameters<Parameters<T['on']>[1]>[0]) => Effect.Effect<unknown, E, R>,
	) => Effect.Effect<void, never, R>;
	onScoped<E, R>(
		names: Parameters<T['on']>[0],
		handler: (
			event: Omit<RawEvent<T>, 'octokit'> & { octokit: GitHubClient<RawEvent<T>['octokit']> },
		) => Effect.Effect<unknown, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
	onRaw: T['on'];
	getWebFlowAuthorizationUrl: T['getWebFlowAuthorizationUrl'];
	getWebFlowAuthorizationUrlEffect: (
		...args: Parameters<T['getWebFlowAuthorizationUrl']>
	) => Effect.Effect<ReturnType<T['getWebFlowAuthorizationUrl']>>;
	getUserOctokit: (
		...args: Parameters<T['getUserOctokit']>
	) => Effect.Effect<GitHubClient<Awaited<ReturnType<T['getUserOctokit']>>>, OctokitError>;
	createToken: AsyncMethod<T['createToken']>;
	checkToken: AsyncMethod<T['checkToken']>;
	resetToken: AsyncMethod<T['resetToken']>;
	refreshToken: AsyncMethod<T['refreshToken']>;
	scopeToken: AsyncMethod<T['scopeToken']>;
	deleteToken: AsyncMethod<T['deleteToken']>;
	deleteAuthorization: AsyncMethod<T['deleteAuthorization']>;
};

const lift = <F extends (...args: never[]) => PromiseLike<unknown>>(method: F): AsyncMethod<F> =>
	((...args: Parameters<F>) => operation(() => method(...args))) as AsyncMethod<F>;

const defer =
	<F extends (...args: never[]) => unknown>(method: F) =>
	(...args: Parameters<F>) =>
		Effect.sync(() => method(...args) as ReturnType<F>);

const liftClient =
	<F extends (...args: never[]) => PromiseLike<object>>(method: F) =>
	(...args: Parameters<F>) =>
		operation(() => method(...args)).pipe(Effect.map(fromOctokit));

export const fromOAuthApp = <T extends OAuthLike>(app: T): OAuthFacade<T> => {
	return {
		raw: app,
		type: app.type,
		octokit: fromOctokit(app.octokit),
		on: <E, R>(
			names: Parameters<T['on']>[0],
			handler: (event: Parameters<Parameters<T['on']>[1]>[0]) => Effect.Effect<unknown, E, R>,
		) =>
			Effect.gen(function* () {
				const context = yield* Effect.context<R>();
				yield* Effect.sync(() => {
					app.on(names, (event) => Effect.runPromiseWith(context)(Effect.suspend(() => handler(event))));
				});
			}),
		onScoped: <E, R>(names: Parameters<T['on']>[0], handler: Parameters<typeof subscribeOAuth<T, E, R>>[2]) =>
			subscribeOAuth(app, names, handler),
		onRaw: app.on,
		getWebFlowAuthorizationUrl: app.getWebFlowAuthorizationUrl,
		getWebFlowAuthorizationUrlEffect: defer(app.getWebFlowAuthorizationUrl),
		getUserOctokit: liftClient(app.getUserOctokit),
		createToken: lift(app.createToken),
		checkToken: lift(app.checkToken),
		resetToken: lift(app.resetToken),
		refreshToken: lift(app.refreshToken),
		scopeToken: lift(app.scopeToken),
		deleteToken: lift(app.deleteToken),
		deleteAuthorization: lift(app.deleteAuthorization),
	} as unknown as OAuthFacade<T>;
};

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
