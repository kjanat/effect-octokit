import { expect, test } from 'bun:test';
import { Effect, Schema, Stream } from 'effect';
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
