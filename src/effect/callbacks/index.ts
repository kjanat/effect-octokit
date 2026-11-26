import { Effect } from 'effect';

/** Install an awaited foreign callback for the lifetime of the enclosing scope. */
export const register = <Args extends ReadonlyArray<unknown>, A, E, R>(
	install: (callback: (...args: Args) => Promise<A>) => () => void,
	handler: (...args: Args) => Effect.Effect<A, E, R>,
) =>
	Effect.gen(function* () {
		const context = yield* Effect.context<R>();
		yield* Effect.acquireRelease(
			Effect.sync(() => {
				const controller = new AbortController();
				const pending = new Set<Promise<A>>();
				let closed = false;
				const callback = (...args: Args): Promise<A> => {
					if (closed) return Promise.reject(new Error('Subscription is closed'));
					const promise = Effect.runPromiseWith(context)(
						Effect.suspend(() => handler(...args)),
						{ signal: controller.signal },
					);
					pending.add(promise);
					void promise.then(
						() => pending.delete(promise),
						() => pending.delete(promise),
					);
					return promise;
				};
				const remove = install(callback);
				return {
					close: () => {
						closed = true;
						try {
							remove();
						} finally {
							controller.abort();
						}
						return Promise.allSettled(pending).then(() => undefined);
					},
				};
			}),
			(subscription) => Effect.promise(() => subscription.close()),
		);
	});

/** Install an awaited callback whose result is ignored by the upstream emitter. */
export const subscribe = <A, E, R>(
	install: (callback: (input: A) => Promise<void>) => () => void,
	handler: (input: A) => Effect.Effect<unknown, E, R>,
) => register(install, (input) => Effect.asVoid(handler(input)));
