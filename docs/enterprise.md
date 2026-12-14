# Connect to GitHub Enterprise

## GitHub Enterprise Server

Set `GHES_URL` to the server origin, `GHES_TOKEN` to a credential that can read global webhooks and `GHES_API_VERSION` to a version your server supports. This example counts hooks on the first page.

```ts
import { enterpriseRequest, enterpriseServerLayer } from '@kjanat/effect-octokit/enterprise';
import { Config, Effect } from 'effect';

const hooks = Effect.gen(function* () {
  const server = yield* Config.String('GHES_URL');
  const auth = yield* Config.Redacted('GHES_TOKEN');
  const apiVersion = yield* Config.String('GHES_API_VERSION');
  return yield* enterpriseRequest('GET /admin/hooks').pipe(
    Effect.provide(enterpriseServerLayer(server, { auth, apiVersion })),
  );
});
const { data } = await Effect.runPromise(hooks);
console.log(data.length);
```

`enterpriseServerLayer` accepts the origin or a URL ending in `/api/v3`. Use `github.request` for routes shared with GitHub.com and `enterpriseRequest` for additional Server routes. The layer also routes [GraphQL requests](graphql.md) to `/api/graphql` on your server.

## GitHub Enterprise Cloud

Use `GitHub.layerConfig()` for `api.github.com`. For an enterprise with a dedicated API host, pass its API URL as `baseUrl` in the [client options](public-api.md). Call `enterpriseCloudRequest(route, params)` for Cloud-specific operations. Its route type includes the additional endpoints for Enterprise Cloud. Use [the REST reference](upstream/rest/README.md) for shared routes.
