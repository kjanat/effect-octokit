import type { Duration } from 'effect';
import { Effect, Stream } from 'effect';
import type { HttpClientResponse } from 'effect/http';

/** Read at most maxBytes of an HTTP error body, returning JSON when complete or the text prefix otherwise. */
export function boundedErrorBody(options: { readonly maxBytes: number; readonly timeout?: Duration.Input }) {
	const { maxBytes, timeout } = options;
	if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid error body limit');
	return (response: HttpClientResponse.HttpClientResponse) =>
		readErrorBody(response, { maxBytes, timeout }).pipe(Effect.orElseSucceed(() => undefined));
}

function readErrorBody(
	response: HttpClientResponse.HttpClientResponse,
	options: { readonly maxBytes: number; readonly timeout?: Duration.Input },
) {
	if (options.maxBytes === 0) return Effect.undefined;
	const text = response.stream.pipe(
		Stream.mapAccum(
			() => options.maxBytes,
			(remaining, chunk) => {
				const size = Math.min(remaining, chunk.byteLength);
				return [remaining - size, [{ bytes: chunk.subarray(0, size), done: size === remaining }]];
			},
		),
		Stream.takeUntil(({ done }) => done),
		Stream.map(({ bytes }) => bytes),
		Stream.decodeText(),
		Stream.mkString,
	);
	return (options.timeout === undefined ? text : text.pipe(Effect.timeout(options.timeout))).pipe(
		Effect.map((body): unknown => {
			if (body === '') return undefined;
			try {
				return JSON.parse(body);
			} catch {
				return body;
			}
		}),
	);
}
