import { oauthAuthorizationUrl as authorizationUrl } from '@octokit/oauth-authorization-url';
import * as methods from '@octokit/oauth-methods';
import { Effect } from 'effect';
import type { OctokitError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';

type Effectify<F> = F extends {
	(...args: infer A): PromiseLike<infer R>;
	(...args: infer B): PromiseLike<infer S>;
	(...args: infer C): PromiseLike<infer T>;
	(...args: infer D): PromiseLike<infer U>;
}
	? {
			(...args: A): Effect.Effect<R, OctokitError>;
			(...args: B): Effect.Effect<S, OctokitError>;
			(...args: C): Effect.Effect<T, OctokitError>;
			(...args: D): Effect.Effect<U, OctokitError>;
		}
	: never;
function liftMethod<F extends (...args: never[]) => PromiseLike<unknown>>(fn: F): Effectify<F>;
function liftMethod(fn: (...args: never[]) => PromiseLike<unknown>) {
	return (...args: never[]) => operation(() => fn(...args));
}

type Deferred<F> = F extends { (...args: infer A): infer R; (...args: infer B): infer S }
	? { (...args: A): Effect.Effect<R>; (...args: B): Effect.Effect<S> }
	: never;
function defer<F extends (...args: never[]) => unknown>(fn: F): Deferred<F>;
function defer(fn: (...args: never[]) => unknown) {
	return (...args: never[]) => Effect.sync(() => fn(...args));
}

export const getWebFlowAuthorizationUrl = methods.getWebFlowAuthorizationUrl;
export const oauthAuthorizationUrl = authorizationUrl;
export const getWebFlowAuthorizationUrlEffect = defer(methods.getWebFlowAuthorizationUrl);
export const oauthAuthorizationUrlEffect = defer(authorizationUrl);
export const exchangeWebFlowCode = liftMethod(methods.exchangeWebFlowCode);
export const createDeviceCode = (options: Parameters<typeof methods.createDeviceCode>[0]) =>
	operation(() => methods.createDeviceCode(options));
export const exchangeDeviceCode = liftMethod(methods.exchangeDeviceCode);
export const checkToken = liftMethod(methods.checkToken);
export const refreshToken = (options: Parameters<typeof methods.refreshToken>[0]) =>
	operation(() => methods.refreshToken(options));
export const scopeToken = (options: Parameters<typeof methods.scopeToken>[0]) =>
	operation(() => methods.scopeToken(options));
export const resetToken = liftMethod(methods.resetToken);
export const deleteToken = liftMethod(methods.deleteToken);
export const deleteAuthorization = liftMethod(methods.deleteAuthorization);
