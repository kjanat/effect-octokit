import { Context, Effect } from 'effect';

export class Waiter extends Context.Service<
	Waiter,
	{ signal: AbortSignal; parent: Context.Context<never> }
>()('@kjanat/effect-octokit/ReadWaiter') {}

export function track<A, E, R>(effect: Effect.Effect<A, E, R>) {
	return Effect.contextWith((parent: Context.Context<never>) => {
		const controller = new AbortController();
		return effect.pipe(
			Effect.provideService(Waiter, { parent, signal: controller.signal }),
			Effect.onInterrupt(() => Effect.sync(() => controller.abort())),
		);
	});
}

export function whileNeeded<E, R>(
	entries: readonly { context: Context.Context<never> }[],
	job: Effect.Effect<void, E, R>,
) {
	const signals = entries.map((entry) => Context.getUnsafe(entry.context, Waiter).signal);
	// Each HTTP operation has its own listeners, including when the planner splits a resolver batch.
	const abandoned = Effect.callback<void>((resume) => {
		const pending = new Set(signals.filter((s): s is AbortSignal => !s.aborted));
		if (!pending.size) {
			resume(Effect.void);
			return;
		}
		const onAbort = (event: Event) => {
			pending.delete(event.target as AbortSignal);
			if (!pending.size) resume(Effect.void);
		};
		for (const signal of pending) signal.addEventListener('abort', onAbort, { once: true });
		return Effect.sync(() => {
			for (const signal of pending) signal.removeEventListener('abort', onAbort);
		});
	});
	return Effect.suspend(() =>
		signals.every((s) => s.aborted) ? Effect.void : Effect.raceFirst(job, abandoned),
	);
}
