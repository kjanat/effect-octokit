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
