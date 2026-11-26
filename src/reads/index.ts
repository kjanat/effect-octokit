import { Array as Arr, Context, Effect, Layer, Predicate, RequestResolver, Semaphore, Stream } from 'effect';
import { GraphQLClientError, GraphQLProtocol } from 'effect/graphql';
import { Headers } from 'effect/http';
import type { GitHubOptions, Secret } from '../index.ts';
import { GitHub } from '../index.ts';
import type { Numbered, Read, Repo, Target } from './fields.ts';
import { descriptor, InvalidRead, ReadNotFound, validate } from './fields.ts';
import { identityOf } from './identity.ts';
import { track, Waiter, whileNeeded } from './lifetime.ts';
import type { QueryRead } from './operations.ts';
import { makeQueryRead } from './operations.ts';
import type { Demand, Entity } from './plan.ts';
import { collect, demand, distribute, finish, queryBatch } from './plan.ts';

export type { Field, Model, ReadFailure } from './fields.ts';
export { InvalidRead, ReadNotFound, ReadResponseError } from './fields.ts';
export interface ReadOptions {
	readonly maxBatchSize?: number;
	readonly concurrency?: number;
}
type Client = GitHub['Service'];
function headers(input: Record<string, unknown>) {
	return Headers.fromInput(
		Object.fromEntries(
			Object.entries(input)
				.filter(
					(pair): pair is [string, string | number] =>
						typeof pair[1] === 'string' || typeof pair[1] === 'number',
				)
				.map(([key, value]) => [key, String(value)]),
		),
	);
}
function graphTransport(client: Client): GraphQLProtocol.GraphQLProtocol['Service'] {
	const base = client.request.endpoint.DEFAULTS.baseUrl;
	const url = base.replace(/\/api\/v3\/?$/, '/api/graphql');
	return GraphQLProtocol.GraphQLProtocol.of({
		execute: (req) =>
			client
				.request({
					method: 'POST',
					url: url === base ? '/graphql' : url,
					query: req.query,
					operationName: req.operationName,
					variables: req.variables,
				})
				.pipe(
					Effect.map((response) => ({
						body: response.data,
						status: response.status,
						headers: headers(response.headers),
					})),
					Effect.mapError(
						(error) =>
							new GraphQLClientError.TransportError({
								description: 'GitHub GraphQL transport failed',
								cause: error,
								...('status' in error ? { status: error.status } : {}),
								...('headers' in error && Predicate.isObject(error.headers)
									? { headers: headers(error.headers) }
									: {}),
							}),
					),
				),
		subscribe: () =>
			Stream.fail(
				new GraphQLClientError.TransportError({
					description: 'The GitHub reads transport accepts queries only',
					fatal: true,
				}),
			),
	});
}
function rest(client: Client, entity: Entity) {
	const { kind, owner, repo } = entity.target;
	const response =
		kind === 'repository'
			? client.rest.repos.get({ owner, repo })
			: kind === 'issue'
				? client.rest.issues.get({ owner, repo, issue_number: entity.target.number })
				: client.rest.pulls.get({ owner, repo, pull_number: entity.target.number });
	return Effect.gen(function* () {
		const { data } = yield* response;
		if (kind === 'issue' && Predicate.isObject(data) && 'pull_request' in data)
			return yield* Effect.fail(new ReadNotFound({ kind }));
		yield* distribute(entity, data, 'rest');
	}).pipe(
		Effect.catch((error) =>
			Effect.sync(() =>
				finish(
					entity,
					error._tag === 'HttpError' && error.status === 404 ? new ReadNotFound({ kind }) : error,
				),
			),
		),
	);
}
interface Reads {
	readonly query: QueryRead;
	readonly repository: Read<'repository'>;
	readonly issue: Read<'issue'>;
	readonly pullRequest: Read<'pullRequest'>;
}
export class GitHubReads extends Context.Service<GitHubReads, Reads>()('@kjanat/effect-octokit/GitHubReads') {
	static layer(options: ReadOptions = {}) {
		return Layer.effect(
			GitHubReads,
			Effect.gen(function* () {
				const client = yield* GitHub;
				const identity = identityOf(client);
				const batch = options.maxBatchSize ?? 10;
				const concurrency = options.concurrency ?? 2;
				if (
					!Number.isSafeInteger(batch) ||
					batch < 1 ||
					batch > 50 ||
					!Number.isSafeInteger(concurrency) ||
					concurrency < 1 ||
					concurrency > 16
				)
					return yield* Effect.fail(
						new InvalidRead({ message: 'maxBatchSize must be 1–50 and concurrency must be 1–16' }),
					);
				const gate = yield* Semaphore.make(concurrency);
				const transport = graphTransport(client);
				const protocol = {
					...transport,
					execute: (input: Parameters<typeof transport.execute>[0]) =>
						gate.withPermit(transport.execute(input)),
				};
				const query = makeQueryRead(protocol, batch, identity === 'token');
				const resolver = RequestResolver.makeGrouped<Demand, Context.Context<never>>({
					key: (entry) => Context.getUnsafe(entry.context, Waiter).parent,
					resolver: (entries) => {
						const jobs: Effect.Effect<void>[] = [];
						const graphEntities: Entity[] = [];
						for (const entity of collect(entries)) {
							if (
								identity === 'token' &&
								[...entity.keys].every((key) => descriptor(entity.target.kind, key)?.graphql)
							)
								graphEntities.push(entity);
							else jobs.push(whileNeeded(entity.entries, gate.withPermit(rest(client, entity))));
						}
						for (const group of Arr.chunksOf(graphEntities, batch)) {
							jobs.push(
								whileNeeded(
									group.flatMap((entity) => entity.entries),
									queryBatch(group, protocol),
								),
							);
						}
						return Effect.all(jobs, { concurrency, discard: true });
					},
				}).pipe(RequestResolver.batchN(identity === 'dynamic' ? 1 : 1000));
				const read = (target: Target, keys: readonly string[]) =>
					Effect.suspend(() => {
						const invalid = validate(target, keys);
						return invalid
							? Effect.fail(new InvalidRead({ message: invalid }))
							: track(Effect.request(demand({ target, keys: [...new Set(keys)] }), resolver));
					});
				// The registered field schemas validate each selected value before completing a demand.
				return {
					query,
					repository: (input: Repo, keys: readonly string[]) =>
						read({ kind: 'repository', owner: input.owner, repo: input.repo }, keys),
					issue: (input: Numbered, keys: readonly string[]) => read({ ...input, kind: 'issue' }, keys),
					pullRequest: (input: Numbered, keys: readonly string[]) =>
						read({ ...input, kind: 'pullRequest' }, keys),
				} as Reads;
			}),
		);
	}
	static layerToken(token: Secret, client?: GitHubOptions, options?: ReadOptions) {
		return GitHubReads.layer(options).pipe(Layer.provide(GitHub.layerToken(token, client)));
	}
}
