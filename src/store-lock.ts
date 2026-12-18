import { Effect, Semaphore } from 'effect';

type Lock = { semaphore: Semaphore.Semaphore; users: number };
const stores = new WeakMap<object, Map<string, Lock>>();

// Count waiters as well as the holder so cancellation cannot split one queue into two.
export function withStoreLock<A, E, R>(store: object, key: string, work: Effect.Effect<A, E, R>) {
	return withStoreSemaphore(store, key, (lock) => lock.withPermits(1)(work));
}

export function withStoreSemaphore<A, E, R>(
	store: object,
	key: string,
	use: (lock: Semaphore.Semaphore) => Effect.Effect<A, E, R>,
) {
	return Effect.acquireUseRelease(
		Effect.sync(() => {
			let locks = stores.get(store);
			if (!locks) {
				locks = new Map();
				stores.set(store, locks);
			}
			let lock = locks.get(key);
			if (!lock) {
				lock = { semaphore: Semaphore.makeUnsafe(1), users: 0 };
				locks.set(key, lock);
			}
			lock.users++;
			return { locks, lock };
		}),
		({ lock }) => use(lock.semaphore),
		({ locks, lock }) =>
			Effect.sync(() => {
				if (--lock.users === 0) locks.delete(key);
			}),
	);
}
