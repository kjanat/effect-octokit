import { Context, Effect } from 'effect';
import { GitHubError } from '../http/model.ts';

interface Target {
	readonly owner: object;
	readonly key: string;
}

interface Operation extends Target {
	active: boolean;
}

const current = Context.Reference<Operation | undefined>('@kjanat/effect-octokit/InstallationOperation', {
	defaultValue: () => undefined,
});

// Local keys belong to one App. Shared keys belong to the same owner as the store lock.
const waits = new WeakMap<object, Map<string, Set<Target>>>();

function reaches(start: Target, source: Target) {
	const pending = new Set([start]);
	const visited = new Set<Set<Target>>();
	for (const target of pending) {
		if (target.owner === source.owner && target.key === source.key) return true;
		const edges = waits.get(target.owner)?.get(target.key);
		if (!edges || visited.has(edges)) continue;
		visited.add(edges);
		for (const edge of edges) pending.add(edge);
	}
	return false;
}

// The lookup fiber owns this context even when its first caller is interrupted.
export const runInstallationOperation = Effect.fnUntraced(function* <A>(
	target: Target,
	work: Effect.Effect<A, GitHubError>,
) {
	const operation = { ...target, active: true };
	return yield* work.pipe(
		Effect.provideService(current, operation),
		Effect.ensuring(
			Effect.sync(() => {
				operation.active = false;
			}),
		),
	);
});

export const awaitInstallation = Effect.fnUntraced(function* <A>(
	target: Target,
	work: Effect.Effect<A, GitHubError>,
) {
	const source = yield* current;
	if (!source?.active) return yield* work;
	return yield* Effect.acquireUseRelease(
		Effect.suspend(() => {
			if (reaches(target, source))
				return Effect.fail(
					new GitHubError({ message: 'Recursive installation token lookup or invalidation' }),
				);
			let keys = waits.get(source.owner);
			if (!keys) {
				keys = new Map();
				waits.set(source.owner, keys);
			}
			let edges = keys.get(source.key);
			if (!edges) {
				edges = new Set();
				keys.set(source.key, edges);
			}
			// Each wait has its own identity, even for concurrent joins of the same key.
			const edge = { ...target };
			edges.add(edge);
			return Effect.succeed({ keys, edges, edge });
		}),
		() => work,
		({ keys, edges, edge }) =>
			Effect.sync(() => {
				edges.delete(edge);
				if (!edges.size) keys.delete(source.key);
			}),
	);
});
