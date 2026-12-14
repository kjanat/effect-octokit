import type { Duration } from 'effect';
import { Effect, Pull, Scope, Stream } from 'effect';
import type { HttpClientResponse } from 'effect/http';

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
