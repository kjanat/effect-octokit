# SDK source layout

The package entry point in `src/index.ts` exposes the `GitHub` service, its layers, client construction and error types. The HTTP implementation lives under `src/http`. Imports of REST types disappear at build time.

The generated route and type definitions under `src/generated` describe GitHub’s API. The `/rest` entry point loads runtime schemas for callers who need validation. The site uses the same route map to build the [REST reference](../docs/upstream/rest/README.md).

The other [entry points](../docs/public-api.md) group client features by task. Provide the same `GitHub` layer to REST, GraphQL and check polling to share transport configuration.
