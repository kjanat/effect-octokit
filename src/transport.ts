import type { Duration } from 'effect';
import { Effect, Stream } from 'effect';
import type { HttpClientResponse } from 'effect/http';

/** Parse JSON on EOF. At the byte limit, return text without waiting for another chunk. */
export function boundedErrorBody(options: { readonly maxBytes: number; readonly timeout?: Duration.Input }) {
	const { maxBytes, timeout } = options;
	if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid error body limit');
	return (response: HttpClientResponse.HttpClientResponse) => {
		if (maxBytes === 0) return Effect.undefined;
		const read = readErrorBody(response, maxBytes);
		return (timeout === undefined ? read : read.pipe(Effect.timeout(timeout))).pipe(
			Effect.orElseSucceed(() => undefined),
		);
	};
}

const readErrorBody = Effect.fnUntraced(function* (
	response: HttpClientResponse.HttpClientResponse,
	maxBytes: number,
) {
	let remaining = maxBytes;
	const body = yield* response.stream.pipe(
		Stream.map((chunk) => {
			const bytes = chunk.subarray(0, remaining);
			remaining -= bytes.byteLength;
			return { bytes, done: remaining === 0 };
		}),
		Stream.takeUntil(({ done }) => done),
		Stream.map(({ bytes }) => bytes),
		Stream.decodeText(),
		Stream.mkString,
	);
	if (body === '') return undefined;
	if (remaining === 0) return body;
	return parseDiagnostic(body);
});

function parseDiagnostic(body: string): unknown {
	try {
		return JSON.parse(body);
	} catch {
		return body;
	}
}
