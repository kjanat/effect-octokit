import { Cause, Effect, Stream } from 'effect';
import { classifyError } from '../errors/index.ts';
import { operation } from '../execution/index.ts';

/** Creates a fresh, pull-driven iterator for each stream execution. */
export const fromIterator = <A>(
	factory: (signal: AbortSignal) => AsyncIterable<A>,
	callerSignal?: AbortSignal,
) =>
	Stream.unwrap(
		Effect.acquireRelease(
			Effect.try({
				try: () => {
					const controller = new AbortController();
					const signal = callerSignal
						? AbortSignal.any([controller.signal, callerSignal])
						: controller.signal;
					try {
						return { controller, iterator: factory(signal)[Symbol.asyncIterator](), pulling: false };
					} catch (error) {
						controller.abort();
						throw error;
					}
				},
				catch: classifyError,
			}),
			(state) =>
				Effect.promise(async () => {
					state.controller.abort();
					if (state.iterator.return) {
						const completion = Promise.resolve(state.iterator.return());
						if (state.pulling) void completion.catch(() => {});
						else await completion;
					}
				}),
		).pipe(
			Effect.map((state) =>
				Stream.fromPull(
					Effect.succeed(
						operation((signal) => {
							const abort = () => state.controller.abort(signal.reason);
							signal.addEventListener('abort', abort, { once: true });
							state.pulling = true;
							return Promise.resolve()
								.then(() => {
									if (state.controller.signal.aborted) throw state.controller.signal.reason;
									return state.iterator.next();
								})
								.finally(() => {
									state.pulling = false;
									signal.removeEventListener('abort', abort);
								});
						}, callerSignal).pipe(
							Effect.flatMap((result) =>
								result.done ? Cause.done() : Effect.succeed([result.value] as const),
							),
						),
					),
				),
			),
		),
	);
