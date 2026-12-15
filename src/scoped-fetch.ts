import { Effect } from 'effect';
import type { GitHubOptions } from './http/model.ts';

/** Own the complete request, including the wait for headers, until its scope closes. */
export const scopedFetch = Effect.fnUntraced(function* (
	fetch: NonNullable<GitHubOptions['fetch']>,
	timeoutMs?: number,
) {
	const scope = yield* Effect.abortSignal;
	return async (url: string, init: RequestInit) => {
		const signals = [scope];
		if (init.signal) signals.push(init.signal);
		if (timeoutMs !== undefined) signals.push(AbortSignal.timeout(timeoutMs));
		const signal = AbortSignal.any(signals);
		signal.throwIfAborted();
		const stopped = Promise.withResolvers<never>();
		const stop = () => stopped.reject(signal.reason);
		signal.addEventListener('abort', stop, { once: true });
		let response: Response;
		try {
			const headers = (async () => fetch(url, { ...init, signal }))().then((response) => {
				if (signal.aborted) {
					void response.body?.cancel(signal.reason).catch(() => undefined);
					signal.throwIfAborted();
				}
				return response;
			});
			response = await Promise.race([headers, stopped.promise]);
		} finally {
			signal.removeEventListener('abort', stop);
		}
		if (signal.aborted) {
			void response.body?.cancel(signal.reason).catch(() => undefined);
			signal.throwIfAborted();
		}
		if (!response.body) return response;
		const reader = response.body.getReader();
		let controller: ReadableStreamDefaultController<Uint8Array>;
		let released = false;
		function release() {
			if (released) return;
			released = true;
			signal.removeEventListener('abort', abort);
			reader.releaseLock();
		}
		function cancel(reason: unknown) {
			if (released) return;
			void reader.cancel(reason).catch(() => undefined);
			release();
		}
		function abort() {
			controller.error(signal.reason);
			cancel(signal.reason);
		}
		const stream = new ReadableStream<Uint8Array>(
			{
				start(c) {
					controller = c;
					signal.addEventListener('abort', abort, { once: true });
				},
				async pull(c) {
					try {
						const chunk = await reader.read();
						if (released) return;
						if (chunk.done) {
							release();
							c.close();
						} else c.enqueue(chunk.value);
					} catch (error) {
						release();
						throw error;
					}
				},
				cancel,
			},
			{ highWaterMark: 0 },
		);
		return Object.defineProperties(new Response(stream, response), {
			url: { value: response.url },
			type: { value: response.type },
			redirected: { value: response.redirected },
			headers: { value: response.headers },
		});
	};
});
