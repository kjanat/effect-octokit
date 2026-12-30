import type { Scope } from 'effect';
import { Clock, Duration, Effect, Exit, identity, Predicate, Schedule, Semaphore, Stream } from 'effect';
import type { HttpClientError, HttpClientResponse } from 'effect/http';
import { FetchHttpClient, HttpClient, HttpClientRequest } from 'effect/http';
import { scopedFetch } from '../scoped-fetch.ts';
import type { GitHubClient, GitHubOptions, GitHubRequestOptions, GitHubResponse } from './model.ts';
import { GitHubError } from './model.ts';
import { pagination } from './pagination.ts';
import { messages } from './prefix.ts';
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
	const { status, headers, request } = response;
	if (status === 204 || status === 205 || request.method === 'HEAD') return Effect.undefined;
	const contentType = headers['content-type'] ?? '';
	if (/json/i.test(contentType)) return response.json;
	if (!contentType) return Effect.map(response.text, (text) => (text === '' ? undefined : text));
	if (contentType.startsWith('text/') || contentType.startsWith('application/octocat-stream'))
		return response.text;
	return response.arrayBuffer;
}

function secondaryLimit(
	response: HttpClientResponse.HttpClientResponse,
	data: unknown,
	decoder: GitHubOptions['decodeErrorBody'],
) {
	// A bounded decoder may return the JSON prefix before the rest of the object arrives.
	const message = Predicate.isString(data)
		? (messages.get(response) ?? decoder?.prefixMessage?.(data))
		: Predicate.hasProperty(data, 'message')
			? data.message
			: undefined;
	return Predicate.isString(message) && /secondary rate limit|abuse detection/i.test(message);
}

function milliseconds(seconds: string | undefined) {
	if (!seconds || !/^\d+$/.test(seconds)) return;
	const value = Number(seconds) * 1000;
	return Number.isSafeInteger(value) ? value : undefined;
}

function retryDelay({ input, attempt }: Schedule.Metadata<number, GitHubError>) {
	return Effect.succeed(input.retryDelayMs(attempt) ?? 0);
}

type Request = HttpClientRequest.HttpClientRequest;
type Dispatch = {
	request: Request;
	cache: Effect.Success<ReturnType<NonNullable<GitHubOptions['etagCache']>>> | undefined;
};
// A missed deadline returns the earliest possible start without reserving it.
type Admit = (deadline?: number) => Effect.Effect<number | undefined>;

// Release the permit before any new preparation, including hooks and token acquisition.
function makeAdmission(interval: number): Admit {
	let nextStart = -Infinity;
	return Effect.fnUntraced(
		function* (deadline = Infinity) {
			if (nextStart >= deadline) return nextStart;
			let now = yield* Clock.currentTimeMillis;
			if (nextStart > now) {
				yield* Effect.sleep(nextStart - now);
				now = yield* Clock.currentTimeMillis;
			}
			if (now >= deadline) return now;
			if (interval) nextStart = now + interval;
		},
		interval ? Semaphore.makeUnsafe(1).withPermits(1) : identity,
	);
}

export type Authorize = (
	request: Request,
	prepareDispatch: (request: Request) => Effect.Effect<Dispatch, never, Scope.Scope>,
	admit: Admit,
) => Effect.Effect<Dispatch, GitHubError, Scope.Scope>;

// Keep credentials private to the client. A Git push uses the installation token,
// never the App JWT or a token intended for a different API origin.
export const gitAccess = new WeakMap<
	GitHubClient,
	{
		token: GitHubOptions['token'];
		fetch: GitHubOptions['fetch'];
	}
>();

function createClient(
	baseUrl: string,
	options: GitHubOptions,
	http: HttpClient.HttpClient,
	admit: Admit,
	authorize?: Authorize,
	installationToken?: GitHubOptions['token'],
): GitHubClient {
	const {
		beforeRequest,
		afterResponse,
		etagCache,
		decodeErrorBody,
		retries,
		fetch: customFetch,
		httpClient,
		auth,
		token: provider,
	} = options;
	const scopedClient = HttpClient.withScope(http);
	const token = provider ?? Effect.succeed(auth);
	const execute = Effect.fnUntraced(function* (
		route: string,
		parameters: Record<string, unknown>,
		policy?: GitHubRequestOptions,
		bufferedAttempt?: { read: boolean },
	) {
		const prepared = yield* Effect.try({
			try: () => prepare(baseUrl, options, route, parameters),
			catch: invalidRequest,
		});
		const prepareDispatch = Effect.fnUntraced(function* (request: Request) {
			const cache = bufferedAttempt && !httpClient && etagCache ? yield* etagCache(request, http) : undefined;
			return { request, cache };
		});
		let dispatch: Dispatch;
		if (authorize) {
			dispatch = yield* authorize(prepared, prepareDispatch, admit);
		} else {
			const secret = yield* token;
			const signed =
				secret && !prepared.headers.authorization
					? HttpClientRequest.bearerToken(prepared, secret)
					: prepared;
			dispatch = yield* prepareDispatch(beforeRequest ? yield* beforeRequest(signed) : signed);
			yield* admit();
		}
		const { request, cache } = dispatch;
		const read = request.method === 'GET' || request.method === 'HEAD';
		if (bufferedAttempt) bufferedAttempt.read = read;
		const follow = read && (policy?.followRedirects ?? options.followRedirects ?? true);
		const client = cache?.client ?? scopedClient;
		const transportClient = follow ? HttpClient.followRedirects(client, 5) : client;
		const fetch = customFetch && (yield* scopedFetch(customFetch));
		const transport =
			fetch &&
			Object.assign((input: RequestInfo | URL, init: RequestInit = {}) => {
				const url = input instanceof Request ? input.url : String(input);
				if (!(init.body instanceof Blob)) return fetch(url, init);
				// FetchHttpClient removes Content-Length. Injected transports need the upload size.
				const headers = new Headers(init.headers);
				headers.set('content-length', String(init.body.size));
				return fetch(url, { ...init, headers });
			}, globalThis.fetch);
		const exchange = transportClient.execute(request).pipe(
			Effect.provideService(FetchHttpClient.RequestInit, { redirect: 'manual' }),
			Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
			Effect.mapError(transportFailure),
		);
		const response = yield* transport
			? exchange.pipe(Effect.provideService(FetchHttpClient.Fetch, transport))
			: exchange;
		if (afterResponse) yield* afterResponse(response);
		const { status, headers } = response;
		if (status === 304 && cache) {
			const restored = yield* cache.restore(response);
			if (restored) return { response, restored };
		}
		if (status < 200 || status >= 300) {
			const redirect = [301, 302, 303, 307, 308].includes(status) && headers.location;
			const data = redirect
				? undefined
				: yield* decodeErrorBody?.(response) ??
						readBody(response).pipe(Effect.orElseSucceed(() => undefined));
			const primary = (status === 403 || status === 429) && headers['x-ratelimit-remaining'] === '0';
			const limited =
				primary ||
				status === 429 ||
				(status === 403 &&
					(headers['retry-after'] !== undefined || secondaryLimit(response, data, decodeErrorBody)));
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

	function raw<A>(
		route: string,
		parameters?: object,
		policy?: GitHubRequestOptions,
	): Effect.Effect<GitHubResponse<A>, GitHubError>;
	function raw(route: string, parameters: object = {}, policy?: GitHubRequestOptions) {
		return Effect.suspend(() => {
			const attempt = { read: true };
			const operation = Effect.scoped(
				Effect.gen(function* () {
					const { response, cache, restored } = yield* execute(route, { ...parameters }, policy, attempt);
					if (restored) return restored;
					const { status, headers } = response;
					const data: unknown = yield* readBody(response).pipe(
						Effect.mapError(() => new GitHubError({ message: 'Invalid GitHub response', status, headers })),
					);
					if (cache) yield* cache.save(response, data);
					return { data, status, headers, url: response.url || response.request.url };
				}),
			).pipe(redactedSpan('GitHub.attempt'));
			// GraphQL labels cannot prove read safety. A query can send a mutation.
			return retries && /^(GET|HEAD) /.test(route)
				? Effect.retry(operation, {
						schedule: Schedule.recurs(retries).pipe(Schedule.modifyDelay(retryDelay)),
						while: (failure: GitHubError) => attempt.read && failure.isRetryable,
					})
				: operation;
		}).pipe(redactedSpan('GitHub.request'));
	}
	const client: GitHubClient = {
		baseUrl,
		credentialMode:
			authorize || provider || options.headers || httpClient || beforeRequest
				? 'dynamic'
				: auth
					? 'token'
					: 'anonymous',
		raw,
		request: raw,
		bodyStream: (route, parameters = {}, policy) =>
			Stream.unwrap(
				execute(route, parameters, policy).pipe(
					Effect.map(({ response }) => response.stream.pipe(Stream.mapError(transportFailure))),
				),
			),
		...pagination(raw),
	};
	if (baseUrl === 'https://api.github.com' && !httpClient && (!authorize || installationToken))
		gitAccess.set(client, { token: installationToken ?? token, fetch: customFetch });
	return client;
}

// Authentication variants of one client share the transport and request queue.
export const makeClientFactory = Effect.fn('GitHub.make')(function* (options: GitHubOptions = {}) {
	const { retries } = options;
	if (retries !== undefined && (!Number.isSafeInteger(retries) || retries < 0))
		return yield* new GitHubError({ message: 'Invalid retry count' });
	const [baseUrl, interval] = yield* Effect.try({
		try: () =>
			[
				normalizeBaseUrl(options.baseUrl ?? 'https://api.github.com'),
				Duration.toMillis(options.minRequestInterval ?? 0),
			] as const,
		catch: invalidRequest,
	});
	const http =
		options.httpClient ?? (yield* HttpClient.HttpClient.pipe(Effect.provide(FetchHttpClient.layer)));
	if (!Number.isFinite(interval) || interval < 0)
		return yield* new GitHubError({ message: 'Invalid request interval' });
	const admit = makeAdmission(interval);
	return (authorize?: Authorize, overrides?: Pick<GitHubOptions, 'afterResponse' | 'token'>) =>
		createClient(baseUrl, { ...options, ...overrides }, http, admit, authorize, overrides?.token);
});

export const makeGitHub = (options?: GitHubOptions) =>
	Effect.map(makeClientFactory(options), (create) => create());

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
