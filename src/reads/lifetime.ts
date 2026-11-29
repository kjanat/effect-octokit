import { Context, Effect } from 'effect';

export class ReadRequesterAbortSignal extends Context.Service<ReadRequesterAbortSignal, AbortSignal>()(
	'@kjanat/effect-octokit/ReadRequesterAbortSignal',
) {}

export function abortWhenReadRequesterIsInterrupted<A, E, R>(read: Effect.Effect<A, E, R>) {
	return Effect.suspend(() => {
		const requesterAbortController = new AbortController();
		return read.pipe(
			Effect.provideService(ReadRequesterAbortSignal, requesterAbortController.signal),
			Effect.onInterrupt(() => Effect.sync(() => requesterAbortController.abort())),
		);
	});
}

export function runUntilEveryReadRequesterIsInterrupted<E, R>(
	requestEntries: readonly { readonly context: Context.Context<never> }[],
	sharedRequestWork: Effect.Effect<void, E, R>,
) {
	const requesterAbortSignals = requestEntries.map((entry) =>
		Context.getUnsafe(entry.context, ReadRequesterAbortSignal),
	);
	const everyRequesterInterrupted = Effect.callback<void>((resume) => {
		const activeRequesterSignals = new Set(requesterAbortSignals.filter((signal) => !signal.aborted));
		if (!activeRequesterSignals.size) {
			resume(Effect.void);
			return;
		}
		const abortListeners = new Map<AbortSignal, () => void>();
		for (const signal of activeRequesterSignals) {
			const forgetRequester = () => {
				activeRequesterSignals.delete(signal);
				if (!activeRequesterSignals.size) resume(Effect.void);
			};
			abortListeners.set(signal, forgetRequester);
			signal.addEventListener('abort', forgetRequester, { once: true });
		}
		return Effect.sync(() => {
			for (const [signal, forgetRequester] of abortListeners)
				signal.removeEventListener('abort', forgetRequester);
		});
	});
	return Effect.suspend(() =>
		requesterAbortSignals.every((signal) => signal.aborted)
			? Effect.void
			: Effect.raceFirst(sharedRequestWork, everyRequesterInterrupted),
	);
}
