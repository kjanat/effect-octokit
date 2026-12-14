import {
	Clock,
	Duration,
	Effect,
	Exit,
	Predicate,
	Redacted,
	Schedule,
	Stream,
	SynchronizedRef,
} from 'effect';
import type { HttpClientError, HttpClientResponse } from 'effect/http';
import { FetchHttpClient, HttpClient, HttpClientRequest } from 'effect/http';
import type { GitHubClient, GitHubOptions, GitHubResponse } from './model.ts';
import { GitHubError } from './model.ts';
import { pagination } from './pagination.ts';
import { normalizeBaseUrl, prepare } from './request.ts';

function invalidRequest(cause: unknown) {
	return cause instanceof GitHubError ? cause : new GitHubError({ message: 'Invalid GitHub request' });
}

function transportFailure() {
	return new GitHubError({ message: 'GitHub transport failed', retryable: true });
}

function readBody(
	response: HttpClientResponse.HttpClientResponse,
): Effect.Effect<unknown, HttpClientError.HttpClientError> {
	if (response.status === 204 || response.status === 205 || response.request.method === 'HEAD')
		return Effect.undefined;
	const contentType = response.headers['content-type'] ?? '';
	if (/json/i.test(contentType)) return response.json;
	if (!contentType) return Effect.map(response.text, (text) => (text === '' ? undefined : text));
	if (contentType.startsWith('text/') || contentType.startsWith('application/octocat-stream'))
		return response.text;
	return response.arrayBuffer;
}

function readErrorBody(
	response: HttpClientResponse.HttpClientResponse,
	options: NonNullable<GitHubOptions['errorBody']>,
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

function milliseconds(seconds: string | undefined) {
	if (!seconds || !/^\d+$/.test(seconds)) return;
	const value = Number(seconds) * 1000;
	return Number.isSafeInteger(value) ? value : undefined;
}

function retryDelay({ input, attempt }: Schedule.Metadata<number, GitHubError>) {
	return Effect.succeed(input.retryDelayMs(attempt) ?? 0);
}

function createClient(
	baseUrl: string,
	options: GitHubOptions,
	http: HttpClient.HttpClient,
	waitForTurn: Effect.Effect<void>,
): GitHubClient {
	const scopedClient = HttpClient.withScope(http);
	const downloadClient =
		options.followRedirects === false ? scopedClient : HttpClient.followRedirects(scopedClient, 5);
	const token = options.token ?? Effect.succeed(options.auth);
	const fetch = options.fetch;
	const transport =
		fetch &&
		Object.assign(
			(input: RequestInfo | URL, init?: RequestInit) =>
				fetch(input instanceof Request ? input.url : String(input), init ?? {}),
			globalThis.fetch,
		);
	const execute = Effect.fnUntraced(function* (
		route: string,
		parameters: Record<string, unknown>,
		bufferedAttempt?: { read: boolean },
	) {
		const prepared = yield* Effect.try({
			try: () => prepare(baseUrl, options, route, parameters),
			catch: invalidRequest,
		});
		const secret = yield* token;
		const signed =
			secret && !prepared.headers.authorization
				? HttpClientRequest.bearerToken(
						prepared,
						Predicate.isString(secret) ? secret : Redacted.value(secret),
					)
				: prepared;
		const request = options.beforeRequest ? yield* options.beforeRequest(signed) : signed;
		const read = request.method === 'GET' || request.method === 'HEAD';
		if (bufferedAttempt) bufferedAttempt.read = read;
		const cache =
			bufferedAttempt && !options.httpClient && options.etagCache
				? yield* options.etagCache(request, http)
				: undefined;
		const transportClient = cache?.client ?? (read ? downloadClient : scopedClient);
		yield* waitForTurn;
		const exchange = transportClient.execute(request).pipe(
			Effect.provideService(FetchHttpClient.RequestInit, { redirect: 'manual' }),
			Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
			Effect.mapError(transportFailure),
		);
		const response = yield* transport
			? exchange.pipe(Effect.provideService(FetchHttpClient.Fetch, transport))
			: exchange;
		if (options.afterResponse) yield* options.afterResponse(response);
		const { status, headers } = response;
		if (status === 304 && cache) {
			const restored = yield* cache.restore(response);
			if (restored) return { response, restored };
		}
		if (status < 200 || status >= 300) {
			const diagnostic = options.errorBody ? readErrorBody(response, options.errorBody) : readBody(response);
			const data: unknown = yield* diagnostic.pipe(Effect.orElseSucceed(() => undefined));
			const primary = (status === 403 || status === 429) && headers['x-ratelimit-remaining'] === '0';
			const limited =
				primary ||
				status === 429 ||
				(status === 403 &&
					(headers['retry-after'] !== undefined ||
						(Predicate.isObject(data) &&
							Predicate.hasProperty(data, 'message') &&
							Predicate.isString(data.message) &&
							/secondary rate limit|abuse detection/i.test(data.message))));
			const reset = primary ? milliseconds(headers['x-ratelimit-reset']) : undefined;
			const untilReset = reset === undefined ? undefined : reset - (yield* Clock.currentTimeMillis);
			const delay = milliseconds(headers['retry-after']);
			return yield* new GitHubError({
				message: `GitHub returned HTTP ${String(status)}`,
				status,
				headers,
				data,
				retryable: limited || status >= 500,
				serverDelayMs: untilReset !== undefined && untilReset > 0 ? Math.max(delay ?? 0, untilReset) : delay,
			});
		}
		return { response, cache };
	});

	function raw<A>(route: string, parameters?: object): Effect.Effect<GitHubResponse<A>, GitHubError>;
	function raw(route: string, parameters: object = {}) {
		return Effect.suspend(() => runRequest(route, parameters)).pipe(redactedSpan('GitHub.request'));
	}
	function runRequest(route: string, parameters: object) {
		const attempt = { read: true };
		const operation = Effect.scoped(
			Effect.gen(function* () {
				const { response, cache, restored } = yield* execute(route, { ...parameters }, attempt);
				if (restored) return restored;
				const { status, headers } = response;
				const data: unknown = yield* readBody(response).pipe(
					Effect.mapError(() => new GitHubError({ message: 'Invalid GitHub response', status, headers })),
				);
				if (cache) yield* cache.save(response, data);
				return { data, status, headers, url: response.url || response.request.url };
			}),
		).pipe(redactedSpan('GitHub.attempt'));
		return options.retries && /^(GET|HEAD) /.test(route)
			? Effect.retry(operation, {
					schedule: Schedule.recurs(options.retries).pipe(Schedule.modifyDelay(retryDelay)),
					while: (failure: GitHubError) => attempt.read && failure.isRetryable,
				})
			: operation;
	}
	return {
		baseUrl,
		credentialMode:
			options.token || options.headers || options.httpClient || options.beforeRequest
				? 'dynamic'
				: options.auth
					? 'token'
					: 'anonymous',
		raw,
		request: raw,
		bodyStream: (route, parameters = {}) =>
			Stream.unwrap(
				execute(route, parameters).pipe(
					Effect.map(({ response }) => response.stream.pipe(Stream.mapError(transportFailure))),
				),
			),
		...pagination(raw),
	};
}

export const makeGitHub = Effect.fn('GitHub.make')(function* (options: GitHubOptions = {}) {
	if (options.retries !== undefined && (!Number.isSafeInteger(options.retries) || options.retries < 0))
		return yield* new GitHubError({ message: 'Invalid retry count' });
	if (
		options.errorBody &&
		(!Number.isSafeInteger(options.errorBody.maxBytes) || options.errorBody.maxBytes < 0)
	)
		return yield* new GitHubError({ message: 'Invalid error body limit' });
	const baseUrl = yield* Effect.try({
		try: () => normalizeBaseUrl(options.baseUrl ?? 'https://api.github.com'),
		catch: invalidRequest,
	});
	const http =
		options.httpClient ?? (yield* HttpClient.HttpClient.pipe(Effect.provide(FetchHttpClient.layer)));
	const interval = yield* Effect.try({
		try: () => Duration.toMillis(options.minRequestInterval ?? 0),
		catch: invalidRequest,
	});
	if (!Number.isFinite(interval) || interval < 0)
		return yield* new GitHubError({ message: 'Invalid request interval' });
	if (!interval) return createClient(baseUrl, options, http, Effect.void);
	const nextStart = yield* SynchronizedRef.make(0);
	const waitForTurn = SynchronizedRef.updateEffect(
		nextStart,
		Effect.fnUntraced(function* (earliest: number) {
			const now = yield* Clock.currentTimeMillis;
			if (earliest > now) yield* Effect.sleep(earliest - now);
			return (yield* Clock.currentTimeMillis) + interval;
		}),
	);
	return createClient(baseUrl, options, http, waitForTurn);
});

function redactedSpan(name: string) {
	return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
		Effect.clockWith((clock) =>
			Effect.acquireUseRelease(
				Effect.makeSpan(name),
				(span) => Effect.withParentSpan(effect, span),
				(span, exit) =>
					Effect.sync(() =>
						span.end(
							clock.currentTimeNanosUnsafe(),
							Exit.isFailure(exit) ? Exit.fail('GitHub request failed') : Exit.void,
						),
					),
			),
		);
}
