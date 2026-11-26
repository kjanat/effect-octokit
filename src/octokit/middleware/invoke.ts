import { Effect } from 'effect';

/** Invoke a promise-returning host handler lazily in the caller's Effect runtime. */
export const invoke = <Args extends ReadonlyArray<unknown>, A>(
	handler: (...args: Args) => PromiseLike<A>,
	...args: Args
): Effect.Effect<A, unknown> =>
	Effect.tryPromise({
		try: () => handler(...args),
		catch: (cause) => cause,
	});

import type { OctokitError } from '../../effect/errors/index.ts';
import { classifyError } from '../../effect/errors/index.ts';
import { operation } from '../../effect/execution/index.ts';

/** Bind a host handler to a facade and defer both setup and invocation. */
export const bindHost =
	<Raw, Options extends unknown[], Args extends unknown[], A>(
		factory: (raw: Raw, ...options: Options) => (...args: Args) => PromiseLike<A>,
	) =>
	(
		facade: { readonly raw: Raw },
		...options: Options
	): Effect.Effect<(...args: Args) => Effect.Effect<A, OctokitError>, OctokitError> =>
		Effect.try({
			try: () => {
				const handle = factory(facade.raw, ...options);
				return (...args: Args) => operation(() => handle(...args));
			},
			catch: classifyError,
		});

export type HostFactory<F> = F extends (
	sdk: infer Raw,
	...options: infer Opts
) => (...args: infer Args) => PromiseLike<infer A>
	? (
			facade: { readonly raw: Raw },
			...options: Opts
		) => Effect.Effect<(...args: Args) => Effect.Effect<A, OctokitError>, OctokitError>
	: never;
