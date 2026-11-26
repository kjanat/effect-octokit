import { Stream } from 'effect';
import { classifyError } from './errors/index.ts';

/** Consume a one-shot response body. Ending consumption cancels and unlocks its reader. */
export const bodyStream = (body: ReadableStream<Uint8Array>) =>
	Stream.fromReadableStream({ evaluate: () => body, onError: classifyError });
