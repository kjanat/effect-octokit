import { Effect, Option, Schema } from 'effect';
import type { HttpClientResponse } from 'effect/http';
import { HttpClient, HttpClientRequest } from 'effect/http';
import { sha256CacheKey } from './cache-key.ts';
import type { GitHubResponse, RequestHeaders } from './http/model.ts';
import { withStoreLock } from './store-lock.ts';

export interface ETagStore<E = never> {
	readonly get: (key: string) => Effect.Effect<string | undefined, E>;
	readonly set: (key: string, value: string) => Effect.Effect<void, E>;
	readonly remove: (key: string) => Effect.Effect<void, E>;
}

type Response = HttpClientResponse.HttpClientResponse;
export type ETagCache = ReturnType<typeof makeETagCache>;

const decodeEntry = Schema.decodeUnknownOption(
	Schema.fromJsonString(
		Schema.Struct({
			key: Schema.String,
			headers: Schema.Record(Schema.String, Schema.String),
			data: Schema.Json,
		}),
	),
);

function noStore(headers: RequestHeaders) {
	return headers['cache-control']
		?.split(',')
		.some((directive) => directive.trim().toLowerCase() === 'no-store');
}

const entityTag = /^(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*"$/;
function cacheable(headers: RequestHeaders) {
	return (
		entityTag.test(headers.etag ?? '') &&
		!noStore(headers) &&
		!headers['set-cookie'] &&
		!headers.vary?.includes('*')
	);
}

// Share request ordering across clients using the same store. Only active keys are retained.
const active = new WeakMap<object, Map<string, symbol>>();

/** Revalidate buffered GETs against GitHub. Store failures leave the network result intact. */
export function makeETagCache<E>(store: ETagStore<E>) {
	return Effect.fnUntraced(function* (
		request: HttpClientRequest.HttpClientRequest,
		http: HttpClient.HttpClient,
	) {
		const { headers } = request;
		if (
			request.method !== 'GET' ||
			noStore(headers) ||
			Object.keys(headers).some((name) => name.startsWith('if-') || name === 'range')
		)
			return undefined;
		const url = Option.getOrUndefined(HttpClientRequest.toUrl(request))?.href;
		if (!url) return undefined;
		const identity = JSON.stringify([
			url,
			Object.keys(headers)
				.sort()
				.map((name) => [name, headers[name]]),
		]);
		const digest = yield* Effect.tryPromise(() => sha256CacheKey(identity)).pipe(
			Effect.orElseSucceed(() => undefined),
		);
		if (!digest) return undefined;
		const key = `etag:${digest}`;
		let revisions = active.get(store);
		if (!revisions) {
			revisions = new Map();
			active.set(store, revisions);
		}
		const latest = revisions;
		const revision = Symbol();
		yield* Effect.acquireRelease(
			Effect.sync(() => latest.set(key, revision)),
			() =>
				Effect.sync(() => {
					if (latest.get(key) === revision) latest.delete(key);
				}),
		);
		const raw = yield* store.get(key).pipe(Effect.orElseSucceed(() => undefined));
		const entry = Option.getOrUndefined(decodeEntry(raw));
		const cached = entry?.key === key && cacheable(entry.headers) ? entry : undefined;
		const conditional = cached
			? HttpClientRequest.setHeader(request, 'if-none-match', cached.headers.etag)
			: request;
		// Add the validator only on the first hop. A redirect must never forward it to another resource.
		const client = cached
			? HttpClient.withScope(HttpClient.make((hop) => http.execute(hop === request ? conditional : hop)))
			: undefined;
		// A Promise-backed mutation can outlive its caller. Hold the lock until it settles.
		const remove = () => store.remove(key).pipe(Effect.ignore, Effect.uninterruptible);
		const persist = (headers: RequestHeaders, data: unknown) => {
			if (!cacheable(headers) || data instanceof ArrayBuffer || data === undefined)
				return cached ? remove() : Effect.void;
			return store
				.set(key, JSON.stringify({ key, headers: { ...headers }, data }))
				.pipe(Effect.ignore, Effect.uninterruptible);
		};
		const commit = (change: () => Effect.Effect<void>) =>
			withStoreLock(
				store,
				key,
				Effect.suspend(() => (latest.get(key) === revision ? change() : Effect.void)),
			);
		const save = (response: Response, data: unknown) =>
			commit(() => {
				if (response.request !== conditional || response.url !== url || response.status !== 200)
					return cached ? remove() : Effect.void;
				return persist(response.headers, data);
			});
		const restore = Effect.fnUntraced(function* (
			response: Response,
		): Effect.fn.Return<GitHubResponse<unknown> | undefined> {
			if (!cached || response.request !== conditional || response.url !== url) return undefined;
			// An independent store writer or capacity eviction can also invalidate the snapshot.
			const revalidate = (change: () => Effect.Effect<void>) =>
				commit(() =>
					Effect.flatMap(store.get(key), (current) =>
						current === raw && latest.get(key) === revision ? change() : Effect.void,
					).pipe(Effect.ignore),
				);
			const fresh = response.headers;
			if (fresh.etag && fresh.etag.replace(/^W\//, '') !== cached.headers.etag.replace(/^W\//, '')) {
				yield* revalidate(remove);
				return undefined;
			}
			const headers = { ...cached.headers, ...fresh };
			yield* revalidate(() => persist(headers, cached.data));
			return { status: 200, headers, data: cached.data, url };
		});
		return { client, save, restore };
	});
}

export function makeInMemoryETagCache(capacity = 100): ETagCache {
	if (!Number.isSafeInteger(capacity) || capacity < 1)
		throw new RangeError('Expected a positive cache capacity');
	const entries = new Map<string, string>();
	return makeETagCache({
		get: (key) => Effect.sync(() => entries.get(key)),
		set: (key, value) =>
			Effect.sync(() => {
				entries.delete(key);
				const oldest = entries.keys().next();
				if (entries.size >= capacity && !oldest.done) entries.delete(oldest.value);
				entries.set(key, value);
			}),
		remove: (key) =>
			Effect.sync(() => {
				entries.delete(key);
			}),
	});
}
