import type { Redacted } from 'effect';
import { Cache, Clock, Effect, Exit } from 'effect';
import type { GitHubError } from '../http/model.ts';

export interface ExpiringCredential {
	readonly token: Redacted.Redacted<string>;
	readonly expiresAt: number;
}

// Cache reuse stops before the credential's actual dispatch deadline.
export const refreshAt = (credential: ExpiringCredential) => credential.expiresAt - 60_000;

export function credentialCache<Key>(
	lookup: (key: Key) => Effect.Effect<ExpiringCredential, GitHubError>,
	capacity: number | 'pending',
) {
	return Cache.makeWith(
		Effect.fnUntraced(function* (key: Key) {
			const credential = yield* lookup(key);
			const ttl =
				capacity === 'pending' ? 0 : Math.max(0, refreshAt(credential) - (yield* Clock.currentTimeMillis));
			return { ...credential, ttl };
		}),
		{
			capacity: capacity === 'pending' ? Number.POSITIVE_INFINITY : capacity,
			timeToLive: (result) => (Exit.isSuccess(result) ? result.value.ttl : 0),
		},
	);
}
