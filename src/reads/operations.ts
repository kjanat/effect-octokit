import { Effect, RequestResolver, Schema } from 'effect';
import type { GraphQL, GraphQLClientError } from 'effect/graphql';
import {
	GraphQLClient,
	GraphQLGroup,
	GraphQL as GraphQLOperations,
	GraphQLProtocol,
	GraphQLResolver,
} from 'effect/graphql';
import { parse } from 'graphql/language/parser.js';
import { getOperationAST } from 'graphql/utilities/getOperationAST.js';
import { InvalidRead } from './fields.ts';
import { abortWhenReadRequesterIsInterrupted, runUntilEveryReadRequesterIsInterrupted } from './lifetime.ts';

type QueryCodec = Schema.Codec<unknown, unknown>;
type ReadableQueryOperation = GraphQL.Operation<'query', string, QueryCodec, QueryCodec>;
type QueryReadFailure = GraphQLClientError.GraphQLClientError | InvalidRead | Schema.SchemaError;
type EncodedQueryResultLookup = (
	variables: unknown,
) => Effect.Effect<unknown, GraphQLClientError.GraphQLClientError | InvalidRead>;

export type QueryRead = <Operation extends ReadableQueryOperation>(
	operation: Operation,
	variables: GraphQL.Variables<Operation>,
) => Effect.Effect<GraphQL.Result<Operation>, QueryReadFailure>;

export function makeQueryRead(
	graphqlProtocol: GraphQLProtocol.GraphQLProtocol['Service'],
	maximumAliasesPerBatch: number,
	requestsMayShareOneQuery: boolean,
): QueryRead {
	const encodedResultLookupByOperation = new WeakMap<ReadableQueryOperation, EncodedQueryResultLookup>();
	const prepareEncodedResultLookup = Effect.fnUntraced(function* (operation: ReadableQueryOperation) {
		const cachedLookup = encodedResultLookupByOperation.get(operation);
		if (cachedLookup) return cachedLookup;
		if (operation.kind !== 'query' || operation.middlewares.length) {
			return yield* new InvalidRead({ message: 'Expected a GraphQL query without operation middleware' });
		}
		const selectedOperation = yield* Effect.try({
			try: () => getOperationAST(parse(operation.document, { noLocation: true }), operation.name),
			catch: () => new InvalidRead({ message: 'Invalid GraphQL document' }),
		});
		if (selectedOperation?.operation !== 'query') {
			return yield* new InvalidRead({ message: 'The selected GraphQL operation must be a query' });
		}
		const operationReturningEncodedResult = GraphQLOperations.query(operation.name, {
			document: operation.template ?? operation.document,
			variables: operation.variables,
			result: Schema.Unknown,
		});
		const graphqlClient = yield* GraphQLClient.make(GraphQLGroup.make(operationReturningEncodedResult)).pipe(
			Effect.provideService(GraphQLProtocol.GraphQLProtocol, graphqlProtocol),
		);
		const executeOperation = graphqlClient[operation.name];
		let lookup: EncodedQueryResultLookup = (variables) => executeOperation(variables);
		if (requestsMayShareOneQuery && operation.template) {
			const aliasedResolver = yield* Effect.try(() => GraphQLResolver.aliased(executeOperation)).pipe(
				Effect.option,
			);
			if (aliasedResolver._tag === 'Some') {
				const batchedResolver = aliasedResolver.value.pipe(RequestResolver.batchN(maximumAliasesPerBatch));
				const resolverReleasedByInterruptedRequesters = RequestResolver.makeWith<
					Parameters<typeof batchedResolver.runAll>[0][number]['request']
				>({
					...batchedResolver,
					runAll: (requestEntries, batchKey) =>
						runUntilEveryReadRequesterIsInterrupted(
							requestEntries,
							batchedResolver.runAll(requestEntries, batchKey),
						),
				});
				const requestThroughSharedQuery = GraphQLResolver.request(resolverReleasedByInterruptedRequesters);
				lookup = (variables) => abortWhenReadRequesterIsInterrupted(requestThroughSharedQuery(variables));
			}
		}
		encodedResultLookupByOperation.set(operation, lookup);
		return lookup;
	});
	return (operation, variables) =>
		prepareEncodedResultLookup(operation).pipe(
			Effect.flatMap((lookup) => lookup(variables)),
			Effect.flatMap(Schema.decodeUnknownEffect(operation.result)),
		);
}
