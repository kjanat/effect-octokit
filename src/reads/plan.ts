import { Effect, Exit, Predicate, Request, Schema } from 'effect';
import { GraphQL, GraphQLClient, GraphQLClientError, GraphQLGroup, GraphQLProtocol } from 'effect/graphql';
import type { ReadFailure, Target } from './fields.ts';
import { descriptor, ReadNotFound, ReadResponseError } from './fields.ts';

export interface Demand extends Request.Request<Record<string, unknown>, ReadFailure> {
	readonly target: Target;
	readonly keys: readonly string[];
}
export const demand = Request.of<Demand>();
type Entry = Request.Entry<Demand>;
export interface Entity {
	target: Target;
	keys: Set<string>;
	entries: Entry[];
}
export function collect(entries: readonly Entry[]): Entity[] {
	const grouped = new Map<string, Entity>();
	for (const entry of entries) {
		const { target, keys } = entry.request;
		const key = JSON.stringify([
			target.owner,
			target.repo,
			target.kind,
			target.kind === 'repository' ? null : target.number,
		]);
		let entity = grouped.get(key);
		if (!entity) {
			entity = { target, keys: new Set(), entries: [] };
			grouped.set(key, entity);
		}
		for (const key of keys) entity.keys.add(key);
		entity.entries.push(entry);
	}
	return [...grouped.values()];
}
export function finish(entity: Entity, error: ReadFailure) {
	for (const entry of entity.entries) entry.completeUnsafe(Exit.fail(error));
}
function restValue(field: string, value: unknown) {
	if (field === 'closed') return value === 'closed' ? true : value === 'open' ? false : value;
	if (field === 'headRefName' || field === 'baseRefName')
		return Predicate.isObject(value) ? value.ref : undefined;
	if (field === 'body' && value === null) return '';
	return value;
}
type Problem = GraphQLClientError.GraphQLError;
export function distribute(
	entity: Entity,
	record: unknown,
	source: 'rest' | 'graphql',
	issues: readonly Problem[] = [],
	basePath: readonly string[] = [],
) {
	return Effect.forEach(
		entity.entries,
		(entry) =>
			Effect.gen(function* () {
				const { keys, target } = entry.request;
				const relevant = issues.filter((issue) => {
					const path = issue.path;
					if (!path?.length) return true;
					for (let i = 0; i < Math.min(path.length, basePath.length); i++)
						if (path[i] !== basePath[i]) return false;
					return path.length <= basePath.length || keys.includes(String(path[basePath.length]));
				});
				if (relevant.length) {
					if (relevant.every((issue) => issue.type === 'NOT_FOUND' || issue.extensions?.type === 'NOT_FOUND'))
						return yield* Effect.fail(new ReadNotFound({ kind: target.kind }));
					return yield* Effect.fail(
						new GraphQLClientError.GraphQLClientError({
							operation: 'GitHubReads',
							reason: new GraphQLClientError.ResponseError({ errors: [relevant[0], ...relevant.slice(1)] }),
						}),
					);
				}
				if (record === null) {
					const blocked = issues.filter((issue) => basePath.every((key, i) => issue.path?.[i] === key));
					if (blocked.length)
						return yield* Effect.fail(
							new GraphQLClientError.GraphQLClientError({
								operation: 'GitHubReads',
								reason: new GraphQLClientError.ResponseError({ errors: [blocked[0], ...blocked.slice(1)] }),
							}),
						);
					return yield* Effect.fail(new ReadNotFound({ kind: target.kind }));
				}
				if (!Predicate.isObject(record))
					return yield* Effect.fail(
						new ReadResponseError({ message: 'GitHub omitted the requested object' }),
					);
				const result: Record<string, unknown> = {};
				for (const key of keys) {
					const field = descriptor(target.kind, key);
					if (!field) return yield* Effect.fail(new ReadResponseError({ message: 'Unknown read field' }));
					const value = source === 'rest' ? restValue(key, record[field.rest]) : record[key];
					result[key] = yield* Schema.decodeUnknownEffect(field.schema)(value);
				}
				return result;
			}).pipe(
				Effect.exit,
				Effect.map((exit) => entry.completeUnsafe(exit)),
			),
		{ discard: true },
	);
}

export function queryBatch(entities: Entity[], protocol: GraphQLProtocol.GraphQLProtocol['Service']) {
	const variables: Record<string, string | number> = {};
	const defs: string[] = [];
	const repos = new Map<string, { alias: string; root: string; fields: Set<string> }>();
	const paths = new Map<Entity, string[]>();
	for (const [i, entity] of entities.entries()) {
		const { owner, repo, kind } = entity.target;
		const id = JSON.stringify([owner, repo]);
		let root = repos.get(id);
		if (!root) {
			const n = repos.size;
			variables[`o${n}`] = owner;
			variables[`r${n}`] = repo;
			defs.push(`$o${n}:String!`, `$r${n}:String!`);
			root = { alias: `r${n}`, root: `repository(owner:$o${n},name:$r${n})`, fields: new Set() };
			repos.set(id, root);
		}
		const keys = [...entity.keys];
		if (kind === 'repository') {
			for (const key of keys) root.fields.add(key);
			paths.set(entity, [root.alias]);
		} else {
			const alias = `n${i}`;
			variables[alias] = entity.target.number;
			defs.push(`$${alias}:Int!`);
			root.fields.add(`${alias}:${kind}(number:$${alias}){${keys.join(' ')}}`);
			paths.set(entity, [root.alias, alias]);
		}
	}
	const roots = [...repos.values()].map((r) => `${r.alias}:${r.root}{${[...r.fields].join(' ')}}`);
	const op = GraphQL.query('GitHubReads', {
		document: `query GitHubReads(${defs.join(',')}){${roots.join(' ')}}`,
		variables: Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Int])),
		result: Schema.Record(Schema.String, Schema.Unknown),
	});
	return Effect.gen(function* () {
		const client = yield* GraphQLClient.make(GraphQLGroup.make(op)).pipe(
			Effect.provideService(GraphQLProtocol.GraphQLProtocol, protocol),
		);
		const result = yield* client.GitHubReads(variables, { partial: true });
		const selectedPaths = [...paths].flatMap(([entity, path]) =>
			[...entity.keys].map((key) => [...path, key]),
		);
		const issues = result.errors.map((issue) => {
			const reported = issue.path;
			return reported?.length &&
				!selectedPaths.some((selection) => reported.every((key, i) => key === selection[i]))
				? { ...issue, path: [] }
				: issue;
		});
		for (const [entity, path] of paths) {
			const row = path.reduce<unknown>((v, k) => (Predicate.isObject(v) ? v[k] : v), result.data);
			yield* distribute(entity, row, 'graphql', issues, path);
		}
	}).pipe(
		Effect.catch((error) =>
			Effect.sync(() => {
				for (const entity of entities) finish(entity, error);
			}),
		),
	);
}
