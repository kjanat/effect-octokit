import type { createAppAuth } from '@octokit/auth-app';
import type { GitHubAuthInterface, OAuthAppAuthInterface } from '@octokit/auth-oauth-app';
import type { Effect } from 'effect';
import type { OctokitError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';

type Tail<A extends unknown[]> = A extends [unknown?, ...infer Rest] ? Rest : never;

type EffectCall<A extends unknown[], R, RequireAuthenticationType extends boolean> = (
	...args: RequireAuthenticationType extends true ? [options: Extract<A[0], { type: string }>, ...Tail<A>] : A
) => Effect.Effect<Awaited<R>, OctokitError>;

export type EffectAuthenticator<F, RequireAuthenticationType extends boolean = false> = F extends {
	(...args: infer A): infer RA;
	(...args: infer B): infer RB;
	(...args: infer C): infer RC;
	(...args: infer D): infer RD;
	(...args: infer E): infer RE;
	(...args: infer G): infer RG;
	(...args: infer H): infer RH;
	(...args: infer I): infer RI;
}
	? EffectCall<A, RA, RequireAuthenticationType> &
			EffectCall<B, RB, RequireAuthenticationType> &
			EffectCall<C, RC, RequireAuthenticationType> &
			EffectCall<D, RD, RequireAuthenticationType> &
			EffectCall<E, RE, RequireAuthenticationType> &
			EffectCall<G, RG, RequireAuthenticationType> &
			EffectCall<H, RH, RequireAuthenticationType> &
			EffectCall<I, RI, RequireAuthenticationType>
	: never;

type StrategyWithEffectHook<
	F extends { hook: (...args: never[]) => PromiseLike<unknown> },
	RequireAuthenticationType extends boolean,
> = EffectAuthenticator<F, RequireAuthenticationType> & {
	hook: EffectAuthenticator<F['hook']>;
};

export type BoundStrategy<F extends { hook: (...args: never[]) => PromiseLike<unknown> }> = F extends AppAuth
	? BoundAppStrategy<F>
	: F extends OAuthAppAuthInterface | GitHubAuthInterface
		? BoundOAuthAppStrategy<F>
		: StrategyWithEffectHook<F, false>;

type AppAuth = ReturnType<typeof createAppAuth>;
type FactoryOption<A extends unknown[], R> =
	unknown extends Awaited<R> ? Extract<A[0], { factory: (...args: never[]) => unknown }> : never;

type AppFactoryOptions<F> = F extends {
	(...args: infer A): infer RA;
	(...args: infer B): infer RB;
	(...args: infer C): infer RC;
	(...args: infer D): infer RD;
	(...args: infer E): infer RE;
	(...args: infer G): infer RG;
	(...args: infer H): infer RH;
	(...args: infer I): infer RI;
}
	? | FactoryOption<A, RA>
		| FactoryOption<B, RB>
		| FactoryOption<C, RC>
		| FactoryOption<D, RD>
		| FactoryOption<E, RE>
		| FactoryOption<G, RG>
		| FactoryOption<H, RH>
		| FactoryOption<I, RI>
	: never;

// An unrelated result cannot promise this caller-selected return type.
declare const factoryProbe: unique symbol;
type FactoryProbe = typeof factoryProbe;

type AppFactoryCall<F, O = AppFactoryOptions<F>> = O extends {
	type: string;
	factory: (...args: infer A) => unknown;
}
	? F extends (options: O & { factory: (...args: A) => FactoryProbe }) => PromiseLike<FactoryProbe>
		? <T>(options: O & { factory: (...args: A) => T }) => Effect.Effect<Awaited<T>, OctokitError>
		: never
	: never;

type Overloads<U> = (U extends unknown ? (call: U) => void : never) extends (call: infer I) => void
	? I
	: never;

export type BoundAppStrategy<F extends AppAuth = AppAuth> = Overloads<
	AppFactoryCall<F> | AppFactoryCall<AppAuth>
> &
	StrategyWithEffectHook<F, true> &
	EffectAuthenticator<AppAuth, true>;

export function bindAppStrategy<F extends AppAuth>(auth: F): BoundAppStrategy<F>;
export function bindAppStrategy(auth: AppAuth): object {
	return bindStrategy(auth);
}

type OAuthBase<F> = F extends GitHubAuthInterface ? GitHubAuthInterface : OAuthAppAuthInterface;

export type BoundOAuthAppStrategy<F extends OAuthAppAuthInterface | GitHubAuthInterface> = Overloads<
	AppFactoryCall<F> | AppFactoryCall<OAuthBase<F>>
> &
	StrategyWithEffectHook<F, true> &
	EffectAuthenticator<OAuthBase<F>, true>;

export function bindOAuthAppStrategy<F extends OAuthAppAuthInterface | GitHubAuthInterface>(
	auth: F,
): BoundOAuthAppStrategy<F>;
export function bindOAuthAppStrategy(auth: OAuthAppAuthInterface | GitHubAuthInterface): object {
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
