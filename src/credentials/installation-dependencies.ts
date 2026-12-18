import { Context, Effect } from 'effect';
import { GitHubError } from '../http/model.ts';

// A local lookup generation or a shared store lock. Edges point to the exact
// node joined by a caller, even after invalidation replaces the current node.
interface Node {
	users: number;
	readonly waits: Set<Operation>;
}

interface Operation {
	readonly node: Node;
	active: boolean;
}

const current = Context.Reference<Operation | undefined>('@kjanat/effect-octokit/InstallationOperation', {
	defaultValue: () => undefined,
});
const shared = new WeakMap<object, Map<string, Node>>();

function reaches(target: Node, source: Node) {
	const pending = new Set([target]);
	for (const node of pending) {
		if (node === source) return true;
		for (const wait of node.waits) pending.add(wait.node);
	}
	return false;
}

// Only the lookup fiber or store lock holder owns the outgoing waits. A caller
// can leave while other callers still need the same pending result.
export const runInstallationOperation = Effect.fnUntraced(function* <A>(work: Effect.Effect<A, GitHubError>) {
	const owner = yield* current;
	if (!owner) return yield* work;
	return yield* work.pipe(
		Effect.ensuring(
			Effect.sync(() => {
				owner.active = false;
				owner.node.waits.clear();
			}),
		),
	);
});

export function installationDependencies(store?: object) {
	const nodes = (store && shared.get(store)) ?? new Map<string, Node>();
	if (store) shared.set(store, nodes);

	return Effect.fnUntraced(function* <A>(
		key: string,
		work: Effect.Effect<A, GitHubError>,
		invalidate = false,
	) {
		const source = yield* current;
		return yield* Effect.acquireUseRelease(
			Effect.suspend(() => {
				const node = nodes.get(key) ?? { users: 0, waits: new Set<Operation>() };
				if (source?.active && reaches(node, source.node))
					return Effect.fail(
						new GitHubError({ message: 'Recursive installation token lookup or invalidation' }),
					);
				// Local invalidation retires this generation. Shared operations
				// serialize on one lock across lookups, deletions and Apps.
				if (!store && invalidate) nodes.delete(key);
				else nodes.set(key, node);
				node.users++;
				const operation = { node, active: true };
				if (source?.active) source.node.waits.add(operation);
				return Effect.succeed(operation);
			}),
			(operation) => Effect.provideService(work, current, operation),
			(operation) =>
				Effect.sync(() => {
					source?.node.waits.delete(operation);
					const { node } = operation;
					if (--node.users === 0 && nodes.get(key) === node) nodes.delete(key);
				}),
		);
	});
}
