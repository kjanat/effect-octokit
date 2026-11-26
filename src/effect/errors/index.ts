import { Predicate } from 'effect';

export type OctokitError =
	| { readonly _tag: 'Cancelled'; readonly originalCause: unknown }
	| { readonly _tag: 'TransportError'; readonly originalCause: unknown }
	| { readonly _tag: 'UnknownError'; readonly originalCause: unknown }
	| {
			readonly _tag: 'WebhookError';
			readonly originalCause: unknown;
			readonly deliveryId: string | undefined;
			readonly children: ReadonlyArray<unknown> | undefined;
	  }
	| { readonly _tag: 'PaginationError'; readonly originalCause: unknown; readonly operation: string }
	| {
			readonly _tag: 'GraphqlError';
			readonly originalCause: unknown;
			readonly errors: ReadonlyArray<unknown>;
			readonly data: unknown;
			readonly headers: unknown;
	  }
	| {
			readonly _tag: 'HttpError';
			readonly originalCause: unknown;
			readonly status: number;
			readonly headers: unknown;
			readonly data: unknown;
			readonly requestId: string | undefined;
	  }
	| {
			readonly _tag: 'RateLimitError';
			readonly originalCause: unknown;
			readonly status: number;
			readonly headers: unknown;
			readonly data: unknown;
			readonly requestId: string | undefined;
			readonly retryAfter: number | undefined;
			readonly reset: number | undefined;
			readonly remaining: number | undefined;
			readonly limit: 'primary' | 'secondary' | 'unknown';
	  };

const header = (headers: unknown, name: string): string | undefined => {
	if (headers instanceof Headers) return headers.get(name) ?? undefined;
	if (!Predicate.isObject(headers)) return undefined;
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === name && typeof value === 'string') return value;
	}
	return undefined;
};

const numberHeader = (headers: unknown, name: string): number | undefined => {
	const value = header(headers, name);
	if (value === undefined || !/^\d+$/.test(value.trim())) return undefined;
	const number = Number(value.trim());
	return Number.isSafeInteger(number) ? number : undefined;
};

const classified = new WeakSet<object>();
const isClassified = (cause: unknown): cause is OctokitError =>
	typeof cause === 'object' && cause !== null && classified.has(cause);

/** Restore SDK request errors for plugins that inspect response, request and retry metadata. */
export const toHookFailure = (cause: unknown): unknown =>
	isClassified(cause) &&
	(cause._tag === 'HttpError' ||
		cause._tag === 'RateLimitError' ||
		cause._tag === 'TransportError' ||
		cause._tag === 'GraphqlError' ||
		cause._tag === 'UnknownError')
		? cause.originalCause
		: cause;

const failure = <T extends OctokitError>(error: T): T => {
	for (const key of Object.keys(error)) {
		if (key !== '_tag' && key !== 'status') {
			Object.defineProperty(error, key, { enumerable: false });
		}
	}
	Object.defineProperty(error, 'toJSON', { value: () => safeDiagnostic(error) });
	Object.defineProperty(error, Symbol.for('nodejs.util.inspect.custom'), {
		value: () => safeDiagnostic(error),
	});
	classified.add(error);
	return error;
};

export const cancelled = (cause: unknown): OctokitError =>
	failure({ _tag: 'Cancelled', originalCause: cause });

const classify = (cause: unknown): OctokitError => {
	if (!Predicate.isObject(cause)) return { _tag: 'UnknownError', originalCause: cause };
	if (cause.name === 'GraphqlResponseError' && Array.isArray(cause.errors)) {
		return {
			_tag: 'GraphqlError',
			originalCause: cause,
			errors: cause.errors,
			data: cause.data,
			headers: cause.headers,
		};
	}
	if (Predicate.isObject(cause.response) && typeof cause.response.status === 'number') {
		const { status, headers, data } = cause.response;
		const requestId = header(headers, 'x-github-request-id');
		const retryAfter = numberHeader(headers, 'retry-after');
		const reset = numberHeader(headers, 'x-ratelimit-reset');
		const remaining = numberHeader(headers, 'x-ratelimit-remaining');
		const secondary = typeof cause.message === 'string' && /secondary rate limit/i.test(cause.message);
		if (status === 429 || (status === 403 && (remaining === 0 || retryAfter !== undefined || secondary))) {
			return {
				_tag: 'RateLimitError',
				originalCause: cause,
				status,
				headers,
				data,
				requestId,
				retryAfter,
				reset,
				remaining,
				limit: secondary ? 'secondary' : remaining === 0 ? 'primary' : 'unknown',
			};
		}
		return { _tag: 'HttpError', originalCause: cause, status, headers, data, requestId };
	}
	if (cause.name === 'HttpError' && cause.status === 500 && 'cause' in cause && cause.cause !== undefined) {
		return { _tag: 'TransportError', originalCause: cause };
	}
	return { _tag: 'UnknownError', originalCause: cause };
};

export const classifyError = (cause: unknown): OctokitError => {
	if (isClassified(cause)) return cause;
	try {
		return failure(classify(cause));
	} catch {
		return failure({ _tag: 'UnknownError', originalCause: cause });
	}
};

export const webhookFailure = (cause: unknown, deliveryId?: string): OctokitError => {
	let children: ReadonlyArray<unknown> | undefined;
	try {
		if (Predicate.isObject(cause) && Array.isArray(cause.errors)) children = cause.errors;
	} catch {}
	return failure({
		_tag: 'WebhookError',
		originalCause: cause,
		deliveryId,
		children,
	});
};

export const paginationFailure = (cause: unknown, operation: string): OctokitError =>
	failure({
		_tag: 'PaginationError',
		originalCause: cause,
		operation,
	});

export const safeDiagnostic = (
	error: OctokitError,
): { readonly _tag: OctokitError['_tag']; readonly status?: number } =>
	'status' in error ? { _tag: error._tag, status: error.status } : { _tag: error._tag };
