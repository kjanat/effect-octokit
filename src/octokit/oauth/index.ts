import { Effect } from 'effect';
import type { App, OAuthApp } from 'octokit';
import type { OctokitError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';
import { fromOctokit, type GitHubClient } from '../../index.ts';

type AsyncMethod<F> = F extends {
	(...args: infer A): PromiseLike<infer R>;
	(...args: infer B): PromiseLike<infer S>;
}
	? { (...args: A): Effect.Effect<R, OctokitError>; (...args: B): Effect.Effect<S, OctokitError> }
	: never;

type OAuthLike = OAuthApp | App['oauth'];
export type OAuthFacade<T extends OAuthLike> = {
	type: T['type'];
	octokit: GitHubClient<T['octokit']>;
	on: T['on'];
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
		type: app.type,
		octokit: fromOctokit(app.octokit),
		on: app.on,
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
