import { Context, Effect, Equal, Fiber } from 'effect';
import { GitHubError } from '../http/model.ts';

// Resources are actual pending lookups and store semaphores. Each holder
// owns its outgoing edges, including calls made by children of its hooks.
interface Resource {
	readonly resource: object;
	readonly cache?: object;
	readonly key?: unknown;
}

interface Owner extends Resource {
	readonly waits: Set<{ target: object }>;
}

export const currentOwner = Context.Reference<Owner | undefined>(
	'@kjanat/effect-octokit/InstallationOperation',
	{
		defaultValue: () => undefined,
	},
);
const owners = new WeakMap<object, Owner>();

function reaches(target: object, source: object) {
	const pending = new Set([target]);
	for (const resource of pending) {
		if (resource === source) return true;
		for (const wait of owners.get(resource)?.waits ?? []) pending.add(wait.target);
	}
	return false;
}

const recursive = () => new GitHubError({ message: 'Recursive installation token lookup or invalidation' });

export const detachLocal = Effect.fnUntraced(function* (cache: object, key: unknown, detach: () => void) {
	const source = yield* currentOwner;
	if (source?.cache === cache && owners.get(source.resource) === source && Equal.equals(source.key, key))
		return yield* recursive();
	detach();
});

export const own = <A>(resource: Resource, work: Effect.Effect<A, GitHubError>) =>
	Effect.acquireUseRelease(
		Effect.sync(() => {
			const owner: Owner = { ...resource, waits: new Set() };
			owners.set(owner.resource, owner);
			return owner;
		}),
		// The owner must outlive automatic interruption of children started by hooks or adapters.
		(owner) =>
			Effect.acquireUseRelease(
				Effect.forkChild(Effect.provideService(work, currentOwner, owner), { startImmediately: true }),
				Fiber.join,
				Fiber.interrupt,
			),
		(owner) =>
			Effect.sync(() => {
				owners.delete(owner.resource);
				owner.waits.clear();
			}),
	);

// Register synchronously with the waiter, before a new worker can call back.
// Two concurrent waits from the same owner must be removable independently.
export function beginWait(source: Owner | undefined, target: object) {
	if (!source || owners.get(source.resource) !== source) return;
	if (reaches(target, source.resource)) return recursive();
	const edge = { target };
	source.waits.add(edge);
	return () => {
		source.waits.delete(edge);
	};
}

export const waitFor = <A>(target: object, work: Effect.Effect<A, GitHubError>) =>
	Effect.acquireUseRelease(
		Effect.flatMap(currentOwner, (source) => {
			const release = beginWait(source, target);
			return release instanceof GitHubError ? Effect.fail(release) : Effect.succeed(release);
		}),
		() => work,
		(release) => Effect.sync(() => release?.()),
	);
