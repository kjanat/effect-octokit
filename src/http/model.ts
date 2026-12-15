import type { Duration, Effect, Redacted, Stream } from 'effect';
import { Data } from 'effect';
import type { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';
import type { Endpoints } from '../generated/endpoints.ts';
import { safeDiagnostic } from './diagnostic.ts';

export type Secret = string | Redacted.Redacted<string>;
export type RequestHeaders = Readonly<Record<string, string>>;
export interface GitHubResponse<A> {
	readonly data: A;
	readonly status: number;
	readonly headers: RequestHeaders;
	readonly url: string;
}

export type GitHubErrorKind =
	'PrimaryRateLimit' | 'SecondaryRateLimit' | 'PermissionDenied' | 'Http' | 'Transport' | 'Other';

export class GitHubError extends Data.TaggedError('GitHubError')<{
	readonly message: string;
	readonly status?: number;
	readonly headers?: RequestHeaders;
	readonly cause?: unknown;
	readonly data?: unknown;
	readonly retryable?: boolean;
	readonly serverDelayMs?: number;
}> {
	get kind(): GitHubErrorKind {
		if (this.status === 403 || this.status === 429) {
			if (this.headers?.['x-ratelimit-remaining'] === '0') return 'PrimaryRateLimit';
			return this.isRetryable ? 'SecondaryRateLimit' : 'PermissionDenied';
		}
		if (this.status !== undefined) return 'Http';
		return this.isRetryable ? 'Transport' : 'Other';
	}
	get isRetryable() {
		return this.retryable === true;
	}
	get retryAfterMs() {
		return this.retryDelayMs(1);
	}
	retryDelayMs(attempt: number) {
		if (!this.isRetryable) return undefined;
		const fallback = this.status === 403 || this.status === 429 ? 60_000 : 1000;
		const index = Number.isSafeInteger(attempt) && attempt > 0 ? attempt : 1;
		// Effect splits long sleeps into timer-sized chunks. Preserve explicit server waits.
		if (this.serverDelayMs !== undefined) {
			const delay = Math.ceil(this.serverDelayMs);
			return Number.isSafeInteger(delay) && this.serverDelayMs >= 0 ? delay : fallback;
		}
		const delay = fallback * 2 ** Math.min(index - 1, 22);
		return Math.min(delay, 2_147_483_647);
	}
	toWorkflowFailure(attempt = 1) {
		return {
			...safeDiagnostic(this),
			kind: this.kind,
			isRetryable: this.isRetryable,
			retryAfterMs: this.retryDelayMs(attempt),
		};
	}
	[Symbol.for('nodejs.util.inspect.custom')]() {
		return safeDiagnostic(this);
	}
	toJSON() {
		return safeDiagnostic(this);
	}
}

export interface GitHubRequestOptions {
	/** Override the client redirect policy for this read, including retries and subsequent pages. */
	readonly followRedirects?: boolean;
}

export interface GitHubOptions {
	readonly etagCache?: import('../etag.ts').ETagCache;
	readonly baseUrl?: string;
	readonly auth?: Secret;
	readonly token?: Effect.Effect<Secret | undefined, GitHubError>;
	readonly apiVersion?: string;
	readonly userAgent?: string;
	readonly headers?: RequestHeaders;
	readonly httpClient?: HttpClient.HttpClient;
	readonly fetch?: (url: string, init: RequestInit) => Promise<Response>;
	/** Opt into retries for transient failures on GET and HEAD requests. */
	readonly retries?: number;
	/** Follow redirects for GET/HEAD requests (default true). Mutations never follow redirects. */
	readonly followRedirects?: boolean;
	/** Override error diagnostics. Return undefined when a diagnostic is unavailable. */
	readonly decodeErrorBody?: {
		(response: HttpClientResponse.HttpClientResponse): Effect.Effect<unknown>;
		/** Recover a message from a text prefix without changing the diagnostic. */
		readonly prefixMessage?: (prefix: string) => string | undefined;
	};
	readonly minRequestInterval?: Duration.Input;
	readonly beforeRequest?: (
		request: HttpClientRequest.HttpClientRequest,
	) => Effect.Effect<HttpClientRequest.HttpClientRequest, GitHubError>;
	readonly afterResponse?: (
		response: HttpClientResponse.HttpClientResponse,
	) => Effect.Effect<void, GitHubError>;
}

export type Route = keyof Endpoints;
export type ResponseData<R extends Route> = Endpoints[R]['response']['data'];
type ParametersOf<R extends Route> = (R extends 'POST /repos/{owner}/{repo}/releases/{release_id}/assets'
	? Omit<Endpoints[R]['parameters'], 'body'> & { readonly body?: Uint8Array | Blob }
	: Endpoints[R]['parameters']) & { readonly headers?: RequestHeaders };
export type ArgumentsOf<R extends Route> =
	Record<never, never> extends ParametersOf<R>
		? [parameters?: ParametersOf<R>, options?: GitHubRequestOptions]
		: [parameters: ParametersOf<R>, options?: GitHubRequestOptions];
type ArrayItem<A> = A extends ReadonlyArray<infer T> ? T : never;
type PageItem<A> =
	A extends ReadonlyArray<infer T>
		? T
		: A extends { commits: ReadonlyArray<infer T> }
			? T
			: A extends { items: ReadonlyArray<infer T> }
				? T
				: A extends object
					? ArrayItem<A[keyof A]>
					: never;

export interface GitHubClient {
	readonly baseUrl: string;
	readonly credentialMode: 'anonymous' | 'token' | 'dynamic';
	request<R extends Route>(
		route: R,
		...args: ArgumentsOf<R>
	): Effect.Effect<GitHubResponse<ResponseData<R>>, GitHubError>;
	raw<A = unknown>(
		route: string,
		parameters?: Record<string, unknown>,
		options?: GitHubRequestOptions,
	): Effect.Effect<GitHubResponse<A>, GitHubError>;
	bodyStream(
		route: string,
		parameters?: Record<string, unknown>,
		options?: GitHubRequestOptions,
	): Stream.Stream<Uint8Array, GitHubError>;
	pages<R extends Route>(
		route: R,
		...args: ArgumentsOf<R>
	): Stream.Stream<GitHubResponse<ResponseData<R>>, GitHubError>;
	items<R extends Route>(
		route: R,
		...args: ArgumentsOf<R>
	): Stream.Stream<PageItem<ResponseData<R>>, GitHubError>;
}
