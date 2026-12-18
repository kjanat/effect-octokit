import { Clock, Effect } from 'effect';
import type { GitHubOptions } from '../http/model.ts';
import { GitHubError } from '../http/model.ts';
import type { ExpiringCredential } from './credential-cache.ts';
import { credentialCache, refreshAt } from './credential-cache.ts';
import type { PreparedInstallationRequest } from './installation-token-request.ts';
import { installationTokenStorage } from './installation-token-store.ts';

type Mint = (request: PreparedInstallationRequest) => Effect.Effect<ExpiringCredential, GitHubError>;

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
		return grant;
	});
	const entries = yield* credentialCache(
		(request: PreparedInstallationRequest) =>
			storage ? storage.exclusive(request.key, lookup(request)) : lookup(request),
		storage ? 0 : 1000,
	);
	const invalidate = (request: PreparedInstallationRequest) => {
		const detach = entries.invalidate(request);
		if (!storage) return detach;
		// Detach before deletion starts. Calls during deletion join the next lookup
		// behind the same lock, even when its grant is too short to persist.
		return storage.exclusive(
			request.key,
			detach.pipe(Effect.andThen(storage.storageKey(request.key)), Effect.flatMap(storage.remove)),
		);
	};
	// A hook or store adapter can delay settlement while its children shut down.
	// Check the deadline for each waiter, including callers joining a shared hit.
	const get = Effect.fnUntraced(function* (request: PreparedInstallationRequest) {
		const grant = yield* entries.get(request);
		if (grant.expiresAt <= (yield* Clock.currentTimeMillis))
			return yield* new GitHubError({ message: 'GitHub returned an expired installation token' });
		return grant;
	});
	return { get, invalidate };
});
