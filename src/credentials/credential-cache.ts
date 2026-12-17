import type { Redacted } from 'effect';
import { Cache, Clock, Effect, Exit, MutableHashMap, Option } from 'effect';
import type { GitHubError } from '../http/model.ts';

export interface ExpiringCredential {
	readonly token: Redacted.Redacted<string>;
	readonly expiresAt: number;
}

// Cache reuse stops before the credential's actual dispatch deadline.
export const refreshAt = (credential: ExpiringCredential) => credential.expiresAt - 60_000;

export const credentialCache = Effect.fnUntraced(function* <Key>(
	lookup: (key: Key) => Effect.Effect<ExpiringCredential, GitHubError>,
	capacity: number,
) {
	const completed = MutableHashMap.empty<Key, ExpiringCredential>();
	const owners = MutableHashMap.empty<Key, object>();

	const settle = Effect.fnUntraced(function* (
		key: Key,
		owner: object,
		exit: Exit.Exit<ExpiringCredential, GitHubError>,
	) {
		const now = yield* Clock.currentTimeMillis;
		// Invalidation can detach an old mint while its waiters finish.
		if (Option.getOrUndefined(MutableHashMap.get(owners, key)) !== owner) return;
		MutableHashMap.remove(owners, key);
		if (Exit.isFailure(exit) || now >= refreshAt(exit.value)) return;
		if (MutableHashMap.size(completed) >= capacity) {
			const oldest = MutableHashMap.keys(completed)[Symbol.iterator]().next();
			if (!oldest.done) MutableHashMap.remove(completed, oldest.value);
		}
		MutableHashMap.set(completed, key, exit.value);
	});

	// Only settled credentials compete for capacity. Effect manages pending
	// lookups until they settle or the last waiter leaves.
	const pending = yield* Cache.make<Key, ExpiringCredential, GitHubError>({
		capacity: Number.POSITIVE_INFINITY,
		timeToLive: 0,
		lookup: (key) => {
			if (capacity === 0) return lookup(key);
			return Effect.acquireUseRelease(
				Effect.sync(() => {
					const owner = {};
					MutableHashMap.set(owners, key, owner);
					return owner;
				}),
				() => lookup(key),
				(owner, exit) => settle(key, owner, exit),
			);
		},
	});
	return {
		get: Effect.fnUntraced(function* (key: Key) {
			const now = yield* Clock.currentTimeMillis;
			const cached = MutableHashMap.get(completed, key);
			if (Option.isSome(cached)) {
				if (now < refreshAt(cached.value)) return cached.value;
				MutableHashMap.remove(completed, key);
			}
			return yield* Cache.get(pending, key);
		}),
		invalidate: Effect.fnUntraced(function* (key: Key) {
			MutableHashMap.remove(owners, key);
			MutableHashMap.remove(completed, key);
			yield* Cache.invalidate(pending, key);
		}),
	};
});
