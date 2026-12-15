# Query GitHub with GraphQL

Set [`GITHUB_TOKEN`](authentication.md) to a token with access to the data you want to query. This example prints the signed-in user’s login.

Describe the fields your query returns with Effect Schema. A GraphQL failure includes the server’s `errors` and any `partialData`. Use `graphqlPages` with a `pageInfo` selector to follow one connection across multiple requests.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { graphql } from '@kjanat/effect-octokit/graphql';
import { Effect, Schema } from 'effect';
import { GraphQL } from 'effect/graphql';

const Viewer = GraphQL.query('Viewer', {
  document: 'query Viewer { viewer { login } }',
  result: Schema.Struct({ viewer: Schema.Struct({ login: Schema.String }) }),
});
const viewer = graphql(Viewer, {});
const { viewer: user } = await Effect.runPromise(viewer.pipe(Effect.provide(GitHub.layerConfig())));
console.log(user.login);
```

## Stream a connection

The query below fetches up to two pages of repositories. Each stream element contains the decoded data for a whole page. The `pageInfo` function selects the connection to follow.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { graphqlPages, PageInfoForward } from '@kjanat/effect-octokit/graphql';
import { Console, Effect, Schema, Stream } from 'effect';

const pages = graphqlPages(
  `query Repositories($cursor: String) {
    viewer {
      repositories(first: 10, after: $cursor) {
        nodes { nameWithOwner }
        pageInfo { hasNextPage endCursor }
      }
    }
  }`,
  Schema.Struct({
    viewer: Schema.Struct({
      repositories: Schema.Struct({
        nodes: Schema.NullOr(Schema.Array(Schema.NullOr(Schema.Struct({ nameWithOwner: Schema.String })))),
        pageInfo: PageInfoForward,
      }),
    }),
  }),
  { pageInfo: (page) => page.viewer.repositories.pageInfo },
);
await Effect.runPromise(
  pages.pipe(
    Stream.take(2),
    Stream.runForEach(({ viewer }) =>
      Console.log(viewer.repositories.nodes?.map((repo) => repo?.nameWithOwner)),
    ),
    Effect.provide(GitHub.layerConfig()),
  ),
);
```

The client passes `endCursor` as `$cursor` on the next request. Set `cursorVariable` if your variable has another name. To work backwards, use `last` and `before`, request `hasPreviousPage` and `startCursor`, decode with `PageInfoBackward` and set `direction: 'backward'`.

## Handle errors and mutations

A missing or repeated cursor when another page is due fails the stream with `GitHubGraphQLError`. GitHub can also return errors alongside data. Treat `partialData` as unknown until you decode it. An unexpected response shape can produce a `SchemaError`. [HTTP failures](failures.md) produce a `GitHubError`.

Define a write with `GraphQL.mutation` and call `graphql(operation, variables)`. Both queries and mutations encode variables with the operation schema and decode results with its result schema. The name must match the operation in the document. The client sends the document as written. It rejects subscriptions and operations with middleware before sending a request. It does not parse the document, so even a query-labelled operation can execute a mutation.

For typed operations, `GraphQLSchemaError.cause` preserves the schema error. Stage `variables` means encoding failed before dispatch. The encoder must produce a map that also serializes as a map. Invalid maps and serialization failures raise `GitHubGraphQLError` with `stage: 'variables'` before dispatch. Server errors omit this field. Stage `response` means the request was sent and the write may have succeeded. Check remote state before retrying an ambiguous write. A [retryable HTTP failure](failures.md) describes the failure alone. It cannot guarantee that repeating a mutation is safe.

```ts
import { graphql } from '@kjanat/effect-octokit/graphql';
import { Schema } from 'effect';
import { GraphQL } from 'effect/graphql';

const Star = GraphQL.mutation('Star', {
  document: `mutation Star($id: ID!) {
    addStar(input: { starrableId: $id }) { clientMutationId }
  }`,
  variables: { id: Schema.String },
  result: Schema.Struct({
    addStar: Schema.NullOr(Schema.Struct({ clientMutationId: Schema.NullOr(Schema.String) })),
  }),
});

const star = (id: string) => graphql(Star, { id });
```

The string overload `graphql(document, resultSchema, variables, operationName)` remains available. Running the Effect again sends the mutation again. To share independent queries, use [batched reads](reads.md).
