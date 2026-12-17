import { Cache, Clock, Context, Effect } from 'effect';
import type { GitHubOptions } from '../http/model.ts';
import { GitHubError } from '../http/model.ts';
import type { ExpiringCredential } from './credential-cache.ts';
import { credentialCache, refreshAt } from './credential-cache.ts';
import type { PreparedInstallationRequest } from './installation-token-request.ts';
import { installationTokenStorage } from './installation-token-store.ts';

type Mint = (request: PreparedInstallationRequest) => Effect.Effect<ExpiringCredential, GitHubError>;

interface Operation {
	readonly owner: object;
	readonly key: string;
	active: boolean;
}
const operations = Context.Reference<readonly Operation[]>('@kjanat/effect-octokit/InstallationOperations', {
	defaultValue: () => [],
});

export const installationTokenCache = Effect.fnUntraced(function* (
	baseUrl: string,
	appId: number | string | undefined,
	options: GitHubOptions,
	mint: Mint,
) {
	// A callback's acceptance policy has no portable identity in the store.
	const localOnly =
		options.httpClient ||
		options.beforeRequest ||
		options.afterResponse ||
		Object.keys(options.headers ?? {}).some((name) => name.toLowerCase() === 'authorization');
	const storage = localOnly ? undefined : yield* installationTokenStorage(baseUrl, appId);
	const owner = storage?.owner ?? {};
	const identity = (request: PreparedInstallationRequest) =>
		storage ? storage.identity(request.key) : request.key;

	// Scope ownership to the lookup fiber, independent of individual waiters.
	const owned = Effect.fnUntraced(function* <A>(
		request: PreparedInstallationRequest,
		work: Effect.Effect<A, GitHubError>,
	) {
		const stack = yield* operations;
		const current = { owner, key: identity(request), active: true };
		const run = storage ? storage.exclusive(request.key, work) : work;
		return yield* run.pipe(
			Effect.provideService(operations, [...stack, current]),
			Effect.ensuring(
				Effect.sync(() => {
					current.active = false;
				}),
			),
		);
	});
	const check = Effect.fnUntraced(function* (request: PreparedInstallationRequest) {
		const key = identity(request);
		if ((yield* operations).some((op) => op.active && op.owner === owner && op.key === key))
			return yield* new GitHubError({ message: 'Recursive installation token lookup or invalidation' });
	});

	const lookup = Effect.fnUntraced(function* (request: PreparedInstallationRequest) {
		const sharedKey = yield* storage ? storage.storageKey(request.key) : Effect.undefined;
		if (storage && sharedKey) {
			const hit = yield* storage.read(sharedKey);
			if (hit) return hit;
		}
		const grant = yield* mint(request);
		if (storage && sharedKey) {
			const now = yield* Clock.currentTimeMillis;
			const deadline = Math.min(refreshAt(grant), now + 59 * 60_000);
			if (deadline > now) yield* Effect.uninterruptible(storage.write(sharedKey, grant.token, deadline));
		}
		if (grant.expiresAt <= (yield* Clock.currentTimeMillis))
			return yield* new GitHubError({ message: 'GitHub returned an expired installation token' });
		return grant;
	});
	const entries = yield* credentialCache(
		(request: PreparedInstallationRequest) => owned(request, lookup(request)),
		storage ? 'pending' : 1000,
	);
	return {
		get: Effect.fnUntraced(function* (request: PreparedInstallationRequest) {
			yield* check(request);
			return yield* Cache.get(entries, request);
		}),
		invalidate: Effect.fnUntraced(function* (request: PreparedInstallationRequest) {
			yield* check(request);
			if (storage) yield* owned(request, Effect.flatMap(storage.storageKey(request.key), storage.remove));
			yield* Cache.invalidate(entries, request);
		}),
	};
});
