import { expect, test } from 'bun:test';
import { runInNewContext } from 'node:vm';
import { Effect, Schema, Stream } from 'effect';
import { GraphQL, GraphQLMiddleware } from 'effect/graphql';
import { graphql, graphqlPages, PageInfoBackward, PageInfoForward } from '../../src/graphql.ts';
import { GitHub } from '../../src/index.ts';

const Viewer = Schema.Struct({ viewer: Schema.Struct({ login: Schema.String }) });
const viewerQuery = 'query Viewer { viewer { login } }';

test('a GraphQL mutation runs once per execution and validates the result', async () => {
	const received: unknown[] = [];
	const layer = GitHub.layer({
		fetch: async (url, init) => {
			expect(url).toBe('https://api.github.com/graphql');
			expect(init.method).toBe('POST');
			received.push(await new Response(init.body).json());
			return Response.json({ data: { addStar: { clientMutationId: 'confirmed' } } });
		},
	});
	const mutation =
		'mutation Star($id: ID!) { addStar(input:{starrableId:$id,clientMutationId:"confirmed"}) { clientMutationId } }';
	const run = graphql(
		mutation,
		Schema.Struct({ addStar: Schema.Struct({ clientMutationId: Schema.String }) }),
		{ id: 'repo' },
		'Star',
	).pipe(Effect.provide(layer));
	expect(received).toEqual([]);
	expect((await Effect.runPromise(run)).addStar.clientMutationId).toBe('confirmed');
	await Effect.runPromise(run);
	expect(received).toEqual(
		Array(2).fill({ query: mutation, variables: { id: 'repo' }, operationName: 'Star' }),
	);
});

test('GraphQL failures retain partial data and paths without accepting malformed success results', async () => {
	const fail = (body: unknown) =>
		Effect.runPromise(
			graphql(viewerQuery, Viewer).pipe(
				Effect.provide(GitHub.layer({ fetch: async () => Response.json(body) })),
				Effect.flip,
			),
		);
	const errors = [{ message: 'missing', type: 'NOT_FOUND', path: ['viewer', 'login'] }];
	expect(await fail({ data: { viewer: null }, errors })).toMatchObject({
		_tag: 'GitHubGraphQLError',
		errors,
		partialData: { viewer: null },
	});
	expect(await fail({})).toHaveProperty('_tag', 'GitHubGraphQLError');
	expect(await fail({ data: { viewer: { login: 0 } } })).toHaveProperty('_tag', 'SchemaError');
});

test('forward pages are demand driven, start fresh, and preserve variables', async () => {
	const requests: unknown[] = [];
	const layer = GitHub.layer({
		fetch: async (_url, init) => {
			const { variables } = await new Response(init.body).json();
			requests.push(variables);
			return Response.json({
				data: {
					repositories: {
						pageInfo: { hasNextPage: !variables.after, endCursor: variables.after ? null : 'end' },
					},
				},
			});
		},
	});
	const pages = graphqlPages(
		'query Repos($after:String,$count:Int!) {repositories: search(query:"is:public",type:REPOSITORY,first:$count,after:$after){pageInfo{hasNextPage endCursor}}}',
		Schema.Struct({ repositories: Schema.Struct({ pageInfo: PageInfoForward }) }),
		{ variables: { count: 5 }, cursorVariable: 'after', pageInfo: (page) => page.repositories.pageInfo },
	);
	await Effect.runPromise(pages.pipe(Stream.take(1), Stream.runCollect, Effect.provide(layer)));
	expect(requests).toEqual([{ count: 5 }]);
	expect(await Effect.runPromise(Stream.runCollect(pages).pipe(Effect.provide(layer)))).toHaveLength(2);
	expect(requests).toEqual([{ count: 5 }, { count: 5 }, { count: 5, after: 'end' }]);
});

test('backward pagination follows startCursor and rejects missing and repeated cursors', async () => {
	const pages = graphqlPages(
		'query Previous($cursor:String){viewer{repositories(last:5,before:$cursor){pageInfo{hasPreviousPage startCursor}}}}',
		Schema.Struct({ viewer: Schema.Struct({ repositories: Schema.Struct({ pageInfo: PageInfoBackward }) }) }),
		{ direction: 'backward', pageInfo: (page) => page.viewer.repositories.pageInfo },
	);
	const collect = (cursor: string | null, more: boolean) =>
		Stream.runCollect(pages).pipe(
			Effect.provide(
				GitHub.layer({
					fetch: async (_url, init) => {
						const { variables } = await new Response(init.body).json();
						return Response.json({
							data: {
								viewer: {
									repositories: {
										pageInfo: { hasPreviousPage: more || !variables.cursor, startCursor: cursor },
									},
								},
							},
						});
					},
				}),
			),
		);
	expect(await Effect.runPromise(collect('previous', false))).toHaveLength(2);
	for (const cursor of [null, 'repeat']) {
		expect(await Effect.runPromise(collect(cursor, true).pipe(Effect.flip))).toHaveProperty(
			'_tag',
			'GitHubGraphQLError',
		);
	}
});

test('named operations encode variables, select their document operation and decode results', async () => {
	const idSchema: Schema.Codec<number, string, unknown> = Schema.FiniteFromString;
	const Star = GraphQL.mutation('Star', {
		document: 'mutation Star($id: ID!) { addStar(input: { starrableId: $id }) { clientMutationId } }',
		variables: { id: idSchema },
		result: Schema.Struct({ addStar: Schema.Struct({ clientMutationId: Schema.FiniteFromString }) }),
	});
	const requests: unknown[] = [];
	const layer = GitHub.layer({
		fetch: async (_, init) => {
			requests.push(await new Response(init.body).json());
			return Response.json({ data: { addStar: { clientMutationId: '42' } } });
		},
	});
	const request = graphql(Star, { id: 7 }).pipe(Effect.provide(layer));
	expect(requests).toHaveLength(0);
	const id: number = (await Effect.runPromise(request)).addStar.clientMutationId;
	expect(id).toBe(42);
	// @ts-expect-error The operation accepts a decoded number, not its wire representation.
	const invalid = graphql(Star, { id: '7' });
	expect((await Effect.runPromise(invalid.pipe(Effect.provide(layer), Effect.flip)))._tag).toBe(
		'GraphQLSchemaError',
	);
	expect(requests).toEqual([{ query: Star.document, operationName: 'Star', variables: { id: '7' } }]);
});

test('typed queries preserve partial errors and mutations are never automatically replayed', async () => {
	const result: Schema.Decoder<typeof Viewer.Type> = Viewer;
	const viewer = GraphQL.query('Viewer', { document: viewerQuery, result });
	const star = GraphQL.mutation('Star', {
		document: 'mutation Star { addStar(input: { starrableId: "repo" }) { clientMutationId } }',
		result: Schema.Struct({ addStar: Schema.Struct({ clientMutationId: Schema.NullOr(Schema.String) }) }),
	});
	let calls = 0;
	const layer = GitHub.layer({
		retries: 2,
		fetch: async () =>
			++calls === 1
				? Response.json({ data: { viewer: null }, errors: [{ message: 'private' }] })
				: new Response(null, { status: 503 }),
	});
	expect(await Effect.runPromise(graphql(viewer, {}).pipe(Effect.provide(layer), Effect.flip))).toMatchObject(
		{
			_tag: 'GitHubGraphQLError',
			partialData: { viewer: null },
		},
	);
	expect(await Effect.runPromise(graphql(star, {}).pipe(Effect.provide(layer), Effect.flip))).toMatchObject({
		status: 503,
	});
	expect(calls).toBe(2);
});

test('typed GraphQL separates local errors from writes with invalid responses', async () => {
	class Auth extends GraphQLMiddleware.Service<Auth>()('test/Auth') {}
	const config = {
		document: 'mutation Increment($n:Int!){ increment(n:$n) }',
		variables: { n: Schema.Finite },
		result: Schema.String,
	};
	const op = GraphQL.mutation('Increment', config);
	let writes = 0;
	let calls = 0;
	const layer = GitHub.layer({
		retries: 2,
		fetch: async () => {
			calls++;
			writes++;
			return calls === 1 ? Response.json({ data: writes }) : new Response(null, { status: 503 });
		},
	});
	const fail = <A, E>(effect: Effect.Effect<A, E, GitHub>) =>
		Effect.runPromise(effect.pipe(Effect.provide(layer), Effect.flip));
	expect(await fail(graphql(op, { n: NaN }))).toMatchObject({
		stage: 'variables',
		cause: { _tag: 'SchemaError' },
	});
	const scalar = GraphQL.query('Scalar', { ...config, variables: Schema.String });
	expect(await fail(graphql(scalar, 'text'))).toHaveProperty('_tag', 'GitHubGraphQLError');
	// @ts-expect-error Middleware is rejected for JavaScript callers too.
	expect(await fail(graphql(op.middleware(Auth), { n: 1 }))).toHaveProperty('_tag', 'GitHubGraphQLError');
	// @ts-expect-error Subscriptions are also rejected at runtime for JavaScript callers.
	expect(await fail(graphql(GraphQL.subscription('Increment', config), { n: 1 }))).toHaveProperty(
		'_tag',
		'GitHubGraphQLError',
	);
	expect([calls, writes]).toEqual([0, 0]);
	expect(await fail(graphql(op, { n: 1 }))).toMatchObject({
		stage: 'response',
		cause: { _tag: 'SchemaError' },
	});
	expect([calls, writes]).toEqual([1, 1]);
	expect(await fail(graphql(GraphQL.query('Increment', config), { n: 1 }))).toHaveProperty('status', 503);
	expect(calls).toBe(2);
});

test('variables maps can cross realms while arrays and class instances fail before dispatch', async () => {
	const op = GraphQL.query('Viewer', { document: viewerQuery, variables: Schema.Unknown, result: Viewer });
	const sent: unknown[] = [];
	const layer = GitHub.layer({
		fetch: async (_, init) => {
			sent.push(await new Response(init.body).json());
			return Response.json({ data: { viewer: { login: 'test' } } });
		},
	});
	const execute = (input: unknown) => graphql(op, input).pipe(Effect.provide(layer));
	for (const invalid of [
		[],
		new Date(),
		new Map(),
		null,
		{ toJSON: (key: string) => (key === 'variables' ? [] : {}) },
		{ toJSON: () => undefined },
		{ value: 1n },
	]) {
		expect(await Effect.runPromise(Effect.flip(execute(invalid)))).toMatchObject({
			_tag: 'GitHubGraphQLError',
			stage: 'variables',
		});
	}
	expect(sent).toHaveLength(0);
	let calls = 0;
	await Effect.runPromise(execute({ toJSON: () => (++calls === 1 ? { n: 1 } : []) }));
	expect(calls).toBe(1);
	expect(sent.pop()).toMatchObject({ variables: { n: 1 } });
	const foreign: unknown = runInNewContext('({n:1})');
	await Effect.runPromise(execute(foreign));
	expect(sent).toEqual([{ query: viewerQuery, operationName: 'Viewer', variables: { n: 1 } }]);
});
