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

export class GitHubError extends Data.TaggedError('GitHubError')<{
	readonly message: string;
	readonly status?: number;
	readonly headers?: RequestHeaders;
	readonly cause?: unknown;
	readonly data?: unknown;
	readonly retryable?: boolean;
}> {
	[Symbol.for('nodejs.util.inspect.custom')]() {
		return safeDiagnostic(this);
	}
	toJSON() {
		return safeDiagnostic(this);
	}
}

export interface GitHubOptions {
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
type ParametersOf<R extends Route> = Endpoints[R]['parameters'] & { readonly headers?: RequestHeaders };
export type ArgumentsOf<R extends Route> =
	Record<never, never> extends ParametersOf<R>
		? [parameters?: ParametersOf<R>]
		: [parameters: ParametersOf<R>];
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
	): Effect.Effect<GitHubResponse<A>, GitHubError>;
	bodyStream(route: string, parameters?: Record<string, unknown>): Stream.Stream<Uint8Array, GitHubError>;
	pages<R extends Route>(
		route: R,
		...args: ArgumentsOf<R>
	): Stream.Stream<GitHubResponse<ResponseData<R>>, GitHubError>;
	items<R extends Route>(
		route: R,
		...args: ArgumentsOf<R>
	): Stream.Stream<PageItem<ResponseData<R>>, GitHubError>;
}
