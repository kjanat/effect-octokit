import { Effect } from 'effect';
import type { OctokitError } from '../errors/index.ts';
import { cancelled, classifyError } from '../errors/index.ts';

export const operation = <A>(
	thunk: (signal: AbortSignal) => PromiseLike<A>,
	callerSignal?: AbortSignal,
): Effect.Effect<A, OctokitError> =>
	Effect.callback((resume, fiberSignal) => {
		if (callerSignal?.aborted) {
			resume(Effect.fail(cancelled(callerSignal.reason)));
			return;
		}
		const controller = new AbortController();
		let settled = false;
		const cleanup = () => {
			callerSignal?.removeEventListener('abort', onCallerAbort);
			fiberSignal.removeEventListener('abort', onFiberAbort);
		};
		const onFiberAbort = () => {
			settled = true;
			cleanup();
			controller.abort(fiberSignal.reason);
		};
		const onCallerAbort = () => {
			if (settled) return;
			settled = true;
			cleanup();
			controller.abort(callerSignal?.reason);
			resume(Effect.fail(cancelled(callerSignal?.reason)));
		};
		fiberSignal.addEventListener('abort', onFiberAbort, { once: true });
		callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
		try {
			Promise.resolve(thunk(controller.signal)).then(
				(value) => {
					if (settled) return;
					settled = true;
					cleanup();
					resume(Effect.succeed(value));
				},
				(cause: unknown) => {
					if (settled) return;
					settled = true;
					cleanup();
					resume(Effect.fail(classifyError(cause)));
				},
			);
		} catch (cause) {
			if (!settled) {
				settled = true;
				cleanup();
				resume(Effect.fail(classifyError(cause)));
			}
		}
	});
