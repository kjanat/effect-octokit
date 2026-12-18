import type { Redacted } from 'effect';
import { Clock, Context, Deferred, Effect, Exit, Fiber, MutableHashMap, Option } from 'effect';
import { GitHubError } from '../http/model.ts';
import { beginWait, currentOwner, detachLocal, own } from './installation-dependencies.ts';

export interface ExpiringCredential {
	readonly token: Redacted.Redacted<string>;
	readonly expiresAt: number;
}

// Cache reuse stops before the credential's actual dispatch deadline.
export const refreshAt = (credential: ExpiringCredential) => credential.expiresAt - 60_000;

interface Pending {
	readonly result: Deferred.Deferred<ExpiringCredential, GitHubError>;
	users: number;
	worker?: Fiber.Fiber<ExpiringCredential, GitHubError>;
}

export const credentialCache = <Key>(
	lookup: (key: Key) => Effect.Effect<ExpiringCredential, GitHubError>,
	capacity: number,
) =>
	Effect.contextWith((construction: Context.Context<never>) => {
		const completed = MutableHashMap.empty<Key, ExpiringCredential>();
		const pending = MutableHashMap.empty<Key, Pending>();
		const retire = (key: Key, entry: Pending) => {
			if (Option.getOrUndefined(MutableHashMap.get(pending, key)) !== entry) return false;
			MutableHashMap.remove(pending, key);
			return true;
		};

		const acquire = Effect.fnUntraced(function* (key: Key) {
			const clock = yield* Clock.Clock;
			const source = yield* currentOwner;
			const cached = Option.getOrUndefined(MutableHashMap.get(completed, key));
			if (cached) {
				if (clock.currentTimeMillisUnsafe() < refreshAt(cached)) return cached;
				MutableHashMap.remove(completed, key);
			}
			const existing = Option.getOrUndefined(MutableHashMap.get(pending, key));
			const entry: Pending = existing ?? { result: Deferred.makeUnsafe(), users: 0 };
			const release = beginWait(source, entry);
			if (release instanceof GitHubError) return yield* release;
			entry.users++;
			if (existing) return { entry, release };
			// Publish before the worker can invoke a hook. The last waiter owns
			// cancellation even when the caller that started the lookup leaves.
			MutableHashMap.set(pending, key, entry);
			const work = own(
				{ resource: entry, cache: pending, key },
				// Match Effect Cache lookup precedence. A caller can override
				// services inherited from the App, including its signing policy.
				Effect.updateContext(
					Effect.suspend(() => lookup(key)),
					(caller: Context.Context<never>) => Context.merge(construction, caller),
				),
			);
			entry.worker = yield* Effect.forkDetach(work, { startImmediately: true });
			entry.worker.addObserver((exit) => {
				if (
					retire(key, entry) &&
					capacity &&
					Exit.isSuccess(exit) &&
					clock.currentTimeMillisUnsafe() < refreshAt(exit.value)
				) {
					if (MutableHashMap.size(completed) >= capacity) {
						const oldest = MutableHashMap.keys(completed)[Symbol.iterator]().next();
						if (!oldest.done) MutableHashMap.remove(completed, oldest.value);
					}
					MutableHashMap.set(completed, key, exit.value);
				}
				Deferred.doneUnsafe(entry.result, exit);
			});
			return { entry, release };
		});

		return Effect.succeed({
			get: (key: Key) =>
				Effect.acquireUseRelease(
					acquire(key),
					(lease) => ('entry' in lease ? Deferred.await(lease.entry.result) : Effect.succeed(lease)),
					(lease) =>
						Effect.suspend(() => {
							if (!('entry' in lease)) return Effect.void;
							const { entry, release } = lease;
							const unlink = Effect.sync(() => release?.());
							if (--entry.users > 0 || !entry.worker || entry.worker.pollUnsafe()) return unlink;
							// New callers need a new generation immediately, but the
							// cancelling caller still waits for this worker to exit.
							retire(key, entry);
							return Fiber.interrupt(entry.worker).pipe(Effect.ensuring(unlink));
						}),
				),
			invalidate: (key: Key) =>
				detachLocal(pending, key, () => {
					MutableHashMap.remove(pending, key);
					MutableHashMap.remove(completed, key);
				}),
		});
	});
