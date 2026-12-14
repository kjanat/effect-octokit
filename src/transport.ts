import type { Duration } from 'effect';
import { Effect, Pull, Scope, Stream } from 'effect';
import type { HttpClientResponse } from 'effect/http';
import { GitHubError } from './http/model.ts';

/** Parse JSON on EOF. At the byte limit, return text without waiting for another chunk. */
export function boundedErrorBody(options: { readonly maxBytes: number; readonly timeout?: Duration.Input }) {
	const { maxBytes, timeout } = options;
	if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid error body limit');
	const decode = (response: HttpClientResponse.HttpClientResponse) => {
		if (maxBytes === 0) return Effect.undefined;
		// Start reader cancellation immediately. A custom stream can leave cancel() pending indefinitely.
		const read = Effect.acquireUseRelease(
			Scope.make(),
			(scope) => Scope.provide(readErrorBody(response, maxBytes), scope),
			(scope, exit) => Effect.forkDetach(Scope.close(scope, exit), { startImmediately: true }),
		);
		return (timeout === undefined ? read : read.pipe(Effect.timeout(timeout))).pipe(
			Effect.orElseSucceed(() => undefined),
		);
	};
	return Object.assign(decode, { prefixMessage });
}

const readErrorBody = Effect.fnUntraced(function* (
	response: HttpClientResponse.HttpClientResponse,
	maxBytes: number,
) {
	const pull = yield* Stream.toPull(response.stream);
	const next = Pull.catchDone(pull, () => Effect.undefined);
	const decoder = new TextDecoder();
	let remaining = maxBytes;
	let body = '';
	while (remaining > 0) {
		const chunks = yield* next;
		if (!chunks) {
			body += decoder.decode();
			return body === '' ? undefined : parseDiagnostic(body);
		}
		for (const chunk of chunks) {
			const bytes = chunk.subarray(0, remaining);
			remaining -= bytes.byteLength;
			body += decoder.decode(bytes, { stream: true });
			if (remaining === 0) break;
		}
	}
	return body + decoder.decode();
});

function parseDiagnostic(body: string): unknown {
	try {
		return JSON.parse(body);
	} catch {
		return body;
	}
}

// Track nesting outside strings so a nested message or quoted JSON cannot trigger a retry.
function prefixMessage(prefix: string): string | undefined {
	if (!prefix.trimStart().startsWith('{')) return;
	let depth = 0;
	for (const token of prefix.matchAll(/"(?:[^"\\]|\\.)*(?:"|$)|[{}[\]]/g)) {
		const value = token[0];
		if (value === '{' || value === '[') depth++;
		else if (value === '}' || value === ']') depth--;
		else if (depth === 1 && parseDiagnostic(value) === 'message') {
			const match = /^\s*:\s*"((?:[^"\\]|\\.)*)/.exec(prefix.slice(token.index + value.length));
			if (!match) continue;
			const message = parseDiagnostic(`"${match[1]}"`);
			return typeof message === 'string' ? message : undefined;
		}
	}
}

/** Scope an injected Fetch implementation, even if it ignores abort during a body read. */
export const scopedFetch = Effect.fnUntraced(function* (
	fetch: NonNullable<import('./http/model.ts').GitHubOptions['fetch']>,
	timeoutMs: number,
) {
	const pending = new Set<() => void>();
	let closed = false;
	yield* Effect.addFinalizer(() =>
		Effect.sync(() => {
			closed = true;
			for (const cancel of pending) cancel();
		}),
	);
	return async (url: string, init: RequestInit) => {
		const deadline = AbortSignal.timeout(timeoutMs);
		const signal = init.signal ? AbortSignal.any([init.signal, deadline]) : deadline;
		const response = await fetch(url, { ...init, signal });
		const body = response.body;
		if (!body) return response;
		if (closed || signal.aborted) {
			void body.cancel().catch(() => undefined);
			throw new Error('GitHub request ended');
		}
		if (!response.ok) {
			pending.add(() => {
				if (!body.locked) void body.cancel().catch(() => undefined);
			});
			return response;
		}
		const reader = body.getReader();
		function release() {
			if (!pending.delete(cancel)) return;
			signal.removeEventListener('abort', cancel);
			reader.releaseLock();
		}
		function cancel() {
			if (!pending.has(cancel)) return;
			void reader.cancel().catch(() => undefined);
			release();
		}
		pending.add(cancel);
		signal.addEventListener('abort', cancel, { once: true });
		return new Response(
			new ReadableStream<Uint8Array>(
				{
					async pull(controller) {
						const chunk = await reader.read();
						signal.throwIfAborted();
						if (chunk.done) {
							release();
							controller.close();
						} else controller.enqueue(chunk.value);
					},
					cancel,
				},
				{ highWaterMark: 0 },
			),
			response,
		);
	};
});

/** Fetch the storage URL from a GitHub download redirect without forwarding API headers. */
export const signedDownload = Effect.fnUntraced(function* (
	fetch: NonNullable<import('./http/model.ts').GitHubOptions['fetch']>,
	location: string,
) {
	const url = URL.parse(location);
	if (url?.protocol !== 'https:' || url.username || url.password) {
		return yield* new GitHubError({ message: 'Invalid signed download URL' });
	}
	const request = yield* scopedFetch(fetch, 60_000);
	return yield* Effect.tryPromise({
		try: (signal) => request(url.href, { signal, redirect: 'error' }),
		catch: () => new GitHubError({ message: 'Signed download failed', retryable: true }),
	});
});
