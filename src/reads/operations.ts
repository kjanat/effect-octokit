import type { Schema } from 'effect';
import { Context, Effect, RequestResolver } from 'effect';
import type { GraphQL, GraphQLClientError } from 'effect/graphql';
import { GraphQLClient, GraphQLGroup, GraphQLProtocol, GraphQLResolver } from 'effect/graphql';
import { InvalidRead } from './fields.ts';
import { track, Waiter, whileNeeded } from './lifetime.ts';

type Codec = Schema.Codec<unknown, unknown>;
type Query = GraphQL.Operation<'query', string, Codec, Codec>;
type QueryFailure = GraphQLClientError.GraphQLClientError | InvalidRead;
type Lookup = (variables: unknown) => Effect.Effect<unknown, QueryFailure>;

export type QueryRead = <Op extends Query>(
	operation: Op,
	variables: GraphQL.Variables<Op>,
) => Effect.Effect<GraphQL.Result<Op>, QueryFailure>;

export function makeQueryRead(
	protocol: GraphQLProtocol.GraphQLProtocol['Service'],
	batchSize: number,
	canBatch: boolean,
): QueryRead {
	const lookups = new WeakMap<Query, Lookup>();
	function prepare(operation: Query) {
		return Effect.gen(function* () {
			const cached = lookups.get(operation);
			if (cached) return cached;
			if (operation.kind !== 'query' || operation.middlewares.length) {
				return yield* Effect.fail(
					new InvalidRead({ message: 'Expected a GraphQL query without operation middleware' }),
				);
			}
			const client = yield* GraphQLClient.make(GraphQLGroup.make(operation)).pipe(
				Effect.provideService(GraphQLProtocol.GraphQLProtocol, protocol),
			);
			const method = client[operation.name];
			let lookup: Lookup = (variables) => method(variables);
			if (canBatch && operation.template) {
				// Some templates (e.g. root fragment spreads) must run as their original document.
				const resolver = yield* Effect.try(() => GraphQLResolver.aliased(method)).pipe(Effect.option);
				if (resolver._tag === 'Some') {
					const base = resolver.value.pipe(
						RequestResolver.grouped((entry) => Context.getUnsafe(entry.context, Waiter).parent),
						RequestResolver.batchN(batchSize),
					);
					const guarded = RequestResolver.makeWith<Parameters<typeof base.runAll>[0][number]['request']>({
						...base,
						runAll: (entries, key) => whileNeeded(entries, base.runAll(entries, key)),
					});
					const run = GraphQLResolver.request(guarded);
					lookup = (variables) => track(run(variables));
				}
			}
			lookups.set(operation, lookup);
			return lookup;
		});
	}
	return <Op extends Query>(operation: Op, variables: GraphQL.Variables<Op>) =>
		// The client decodes with this operation's result schema before returning.
		Effect.flatMap(prepare(operation), (lookup) => lookup(variables)) as Effect.Effect<
			GraphQL.Result<Op>,
			QueryFailure
		>;
}
