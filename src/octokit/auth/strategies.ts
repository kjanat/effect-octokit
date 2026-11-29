import type { createAppAuth } from '@octokit/auth-app';
import type { GitHubAuthInterface, OAuthAppAuthInterface } from '@octokit/auth-oauth-app';
import type { Effect } from 'effect';
import type { OctokitError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';

type EffectCall<A extends unknown[], R> = (...args: A) => Effect.Effect<Awaited<R>, OctokitError>;

export type EffectAuthenticator<F> = F extends {
	(...args: infer A): PromiseLike<infer RA>;
	(...args: infer B): PromiseLike<infer RB>;
	(...args: infer C): PromiseLike<infer RC>;
	(...args: infer D): PromiseLike<infer RD>;
	(...args: infer E): PromiseLike<infer RE>;
	(...args: infer G): PromiseLike<infer RG>;
	(...args: infer H): PromiseLike<infer RH>;
	(...args: infer I): PromiseLike<infer RI>;
}
	? EffectCall<A, RA> &
			EffectCall<B, RB> &
			EffectCall<C, RC> &
			EffectCall<D, RD> &
			EffectCall<E, RE> &
			EffectCall<G, RG> &
			EffectCall<H, RH> &
			EffectCall<I, RI>
	: never;

export type BoundStrategy<F extends { hook: (...args: never[]) => PromiseLike<unknown> }> =
	EffectAuthenticator<F> & {
		hook: EffectAuthenticator<F['hook']>;
	};

type AppAuth = ReturnType<typeof createAppAuth>;
type AppFactoryOptions<F> = F extends {
	(...args: infer A): unknown;
	(...args: infer B): unknown;
	(...args: infer C): unknown;
	(...args: infer D): unknown;
	(...args: infer E): unknown;
	(...args: infer G): unknown;
	(...args: infer H): unknown;
	(...args: infer I): unknown;
}
	? Extract<(A | B | C | D | E | G | H | I)[0], { factory: (...args: never[]) => unknown }>
	: never;

export type BoundAppStrategy = (<T>(
	options: AppFactoryOptions<AppAuth> & { factory: (...args: never[]) => T },
) => Effect.Effect<Awaited<T>, OctokitError>) &
	BoundStrategy<AppAuth>;

export function bindAppStrategy(auth: AppAuth): BoundAppStrategy;
export function bindAppStrategy(auth: AppAuth) {
	return bindStrategy(auth);
}

export type BoundOAuthAppStrategy<F extends OAuthAppAuthInterface | GitHubAuthInterface> = (<T>(
	options: AppFactoryOptions<F> & { factory: (...args: never[]) => T },
) => Effect.Effect<Awaited<T>, OctokitError>) &
	BoundStrategy<F>;

export function bindOAuthAppStrategy<F extends OAuthAppAuthInterface | GitHubAuthInterface>(
	auth: F,
): BoundOAuthAppStrategy<F>;
export function bindOAuthAppStrategy<F extends OAuthAppAuthInterface | GitHubAuthInterface>(auth: F) {
	return bindStrategy(auth);
}

type StrategyAuthenticator = ((...args: never[]) => PromiseLike<unknown>) & {
	hook: (...args: never[]) => PromiseLike<unknown>;
};

/** Bind an existing authenticator without replacing its state or request hook. */
export function bindStrategy<F extends StrategyAuthenticator>(auth: F): BoundStrategy<F>;
export function bindStrategy(auth: StrategyAuthenticator) {
	return Object.assign((...args: never[]) => operation(() => auth(...args)), {
		hook: (...args: never[]) => operation(() => auth.hook(...args)),
	});
}

/** Acquire a strategy lazily, including any environment reads performed by its factory. */
export function createStrategy<A extends unknown[], F extends StrategyAuthenticator>(
	factory: (...args: A) => F,
	...args: A
): Effect.Effect<BoundStrategy<F>, OctokitError> {
	return operation(async () => bindStrategy(factory(...args)));
}
