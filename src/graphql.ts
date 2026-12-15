import { Data, Effect, Option, Schema, Stream } from 'effect';
import type { GraphQL } from 'effect/graphql';
import type { GitHubError } from './index.ts';
import { GitHub } from './index.ts';

const GraphQLIssue = Schema.Struct({
	message: Schema.String,
	type: Schema.optional(Schema.String),
	path: Schema.optional(Schema.Array(Schema.Union([Schema.String, Schema.Int]))),
	locations: Schema.optional(Schema.Array(Schema.Struct({ line: Schema.Int, column: Schema.Int }))),
	extensions: Schema.optional(Schema.Record(Schema.String, Schema.Unknown)),
});
const decodeEnvelope = Schema.decodeUnknownEffect(
	Schema.Struct({
		data: Schema.optional(Schema.Unknown),
		errors: Schema.optional(Schema.Array(GraphQLIssue)),
	}),
);

export class GitHubGraphQLError extends Schema.TaggedError<
	GitHubGraphQLError,
	{ readonly brand: unique symbol }
>()('GitHubGraphQLError', {
	message: Schema.String,
	errors: Schema.Array(GraphQLIssue),
	stage: Schema.optional(Schema.Literal('variables')),
	partialData: Schema.optional(Schema.Unknown),
}) {}

export class GraphQLSchemaError extends Data.TaggedError('GraphQLSchemaError')<{
	readonly stage: 'variables' | 'response';
	readonly cause: Schema.SchemaError;
}> {}

type Variables = Readonly<Record<string, unknown>>;
type GraphQLFailure = GitHubGraphQLError | GitHubError | Schema.SchemaError;

export type GitHubOperation = GraphQL.Operation<
	'query' | 'mutation',
	string,
	Schema.Encoder<unknown>,
	Schema.Decoder<unknown>
>;

export function graphql<Op extends GitHubOperation>(
	operation: Op,
	variables: GraphQL.Variables<Op>,
): Effect.Effect<GraphQL.Result<Op>, GitHubGraphQLError | GitHubError | GraphQLSchemaError, GitHub>;
export function graphql<A>(
	document: string,
	resultSchema: Schema.Decoder<A>,
	variables?: Variables,
	operationName?: string,
): Effect.Effect<A, GraphQLFailure, GitHub>;
export function graphql(...args: GraphQLArguments) {
	if (isDocumentCall(args)) return execute(...args);
	const [op, input] = args;
	if (op.middlewares.length || (op.kind !== 'query' && op.kind !== 'mutation')) {
		return Effect.fail(
			new GitHubGraphQLError({ message: 'Expected a query or mutation without middleware', errors: [] }),
		);
	}
	return Schema.encodeUnknownEffect(op.variables)(input).pipe(
		Effect.mapError((cause) => new GraphQLSchemaError({ stage: 'variables', cause })),
		Effect.flatMap((encoded) =>
			Effect.try({
				try: () => {
					if (!isVariablesMap(encoded)) throw new TypeError();
					// Snapshot exactly once, including a key-sensitive or stateful toJSON.
					const wire: { variables?: unknown } = JSON.parse(JSON.stringify({ variables: encoded }));
					if (!isVariablesMap(wire.variables)) throw new TypeError();
					return wire.variables;
				},
				catch: () =>
					new GitHubGraphQLError({
						stage: 'variables',
						message: 'Expected a serializable GraphQL variables map',
						errors: [],
					}),
			}),
		),
		Effect.flatMap((variables) => {
			return execute(op.document, op.result, variables, op.name).pipe(
				Effect.catchTag('SchemaError', (cause) =>
					Effect.fail(new GraphQLSchemaError({ stage: 'response', cause })),
				),
			);
		}),
	);
}

function isVariablesMap(value: unknown) {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	// Object.prototype belongs to the producing realm, but its parent is always null.
	const prototype: unknown = Object.getPrototypeOf(value);
	return prototype === null || (typeof prototype === 'object' && Object.getPrototypeOf(prototype) === null);
}

type DocumentCall = [string, Schema.Decoder<unknown>, Variables?, string?];
type GraphQLArguments = [GitHubOperation, unknown] | DocumentCall;

function isDocumentCall(args: GraphQLArguments): args is DocumentCall {
	return typeof args[0] === 'string';
}

const execute = Effect.fn('GitHub.graphql')(function* (
	document: string,
	resultSchema: Schema.Decoder<unknown>,
	variables: unknown = {},
	operationName?: string,
) {
	const github = yield* GitHub;
	const response = yield* github.raw('POST /graphql', {
		data: { query: document, variables, operationName },
	});
	const envelope = yield* decodeEnvelope(response.data);
	if (envelope.errors?.length || !Object.hasOwn(envelope, 'data')) {
		return yield* new GitHubGraphQLError({
			message: envelope.errors?.[0]?.message ?? 'Missing GraphQL response data',
			errors: envelope.errors ?? [],
			partialData: envelope.data,
		});
	}
	return yield* Schema.decodeUnknownEffect(resultSchema)(envelope.data);
});

export const PageInfoForward = Schema.Struct({
	hasNextPage: Schema.Boolean,
	endCursor: Schema.NullOr(Schema.String),
});
export const PageInfoBackward = Schema.Struct({
	hasPreviousPage: Schema.Boolean,
	startCursor: Schema.NullOr(Schema.String),
});

export type GraphQLPageOptions<A> = {
	readonly variables?: Variables;
	readonly operationName?: string;
	readonly cursorVariable?: string;
} & (
	| { readonly direction?: 'forward'; readonly pageInfo: (page: A) => typeof PageInfoForward.Type }
	| { readonly direction: 'backward'; readonly pageInfo: (page: A) => typeof PageInfoBackward.Type }
);

export function graphqlPages<A>(
	document: string,
	resultSchema: Schema.Decoder<A>,
	options: GraphQLPageOptions<A>,
): Stream.Stream<A, GraphQLFailure, GitHub> {
	return Stream.suspend(() => {
		const variable = options.cursorVariable ?? 'cursor';
		const variables = options.variables ?? {};
		const seen = new Set([variables[variable]]);
		return Stream.paginate(variables, (current) =>
			Effect.gen(function* () {
				const page = yield* graphql(document, resultSchema, current, options.operationName);
				const cursor =
					options.direction === 'backward'
						? backwardCursor(options.pageInfo(page))
						: forwardCursor(options.pageInfo(page));
				if (cursor === undefined) return [[page], Option.none<Variables>()] as const;
				if (!cursor || seen.has(cursor))
					return yield* new GitHubGraphQLError({
						message: 'Missing or repeated GraphQL pagination cursor',
						errors: [],
					});
				seen.add(cursor);
				return [[page], Option.some({ ...current, [variable]: cursor })] as const;
			}),
		);
	});
}
function backwardCursor(info: typeof PageInfoBackward.Type) {
	return info.hasPreviousPage ? info.startCursor : undefined;
}
function forwardCursor(info: typeof PageInfoForward.Type) {
	return info.hasNextPage ? info.endCursor : undefined;
}
