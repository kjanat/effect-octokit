# SDK reference

Import `GitHub` from `@kjanat/effect-octokit`. Yield it inside `Effect.gen` and supply a layer when running your program. For applications that pass a client directly, `yield* makeGitHub(options)` gives you the same service value.

## Configure a client

| Use case                              | Provider                                      |
| ------------------------------------- | --------------------------------------------- |
| Public data                           | `GitHub.layer()`                              |
| A token you already have              | `GitHub.layerToken(token)`                    |
| A token from `GITHUB_TOKEN`           | `GitHub.layerConfig()`                        |
| A custom Effect HTTP client           | `GitHub.layerWithHttpClient()`                |
| A token that changes between requests | `layerWithTokenProvider(effect)` from `/auth` |
| A GitHub Actions runner               | `actionsLayer()` from `/actions`              |

The default client uses `https://api.github.com` and sends `2026-03-10` in the `X-GitHub-Api-Version` header. Set `baseUrl` and `apiVersion` to target a different host or version. The generated endpoint types stay the same when you change that header.

| Option                          | Behavior                                                                                                                                             |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth`                          | Accepts a fixed string or redacted token.                                                                                                            |
| `token`                         | Runs a credential Effect on each attempt. A returned `undefined` leaves the request unsigned unless a header already supplies credentials.           |
| `userAgent`, `headers`          | Set client defaults. Request headers override matching defaults.                                                                                     |
| `httpClient`, `fetch`           | Supply an Effect HTTP client or replace the fetch function used by the default transport.                                                            |
| `beforeRequest`                 | Receives the signed request and returns an Effect with the request to send.                                                                          |
| `afterResponse`                 | Runs before status checks and body reads. [Strict mints](apps.md#dispatch-and-request-pacing) provide metadata only.                                 |
| `followRedirects`               | Follow up to five redirects on GET and HEAD by default. Writes never follow redirects.                                                               |
| `decodeErrorBody`               | Choose how to [read HTTP error bodies](failures.md#limit-error-bodies).                                                                              |
| `etagCache`                     | [Revalidate cached GET responses](conditional-requests.md) with `If-None-Match`.                                                                     |
| `retries`, `minRequestInterval` | Set the number of [extra read attempts](failures.md#limit-retries) and the minimum time between request starts on this client. Both default to zero. |

## Send a request

- `github.request(route, params)` infers the parameters and response from a [REST route](upstream/rest/README.md). The response contains `data`, `status`, `headers` and `url`. Failures use [GitHubError](failures.md).
- `github.pages(route, params)` and `github.items(route, params)` return [streams](pagination.md) of responses and records respectively.
- `github.raw(route, params)` accepts a custom route and returns `unknown` data by default. `github.bodyStream(route, params)` streams response bytes.

All five methods accept an optional third argument of type `GitHubRequestOptions`. For example, `github.raw('GET /archive', {}, { followRedirects: false })` exposes a redirect as a `GitHubError` with its status and `headers?.location`. The override applies to retries, cache revalidation and every page of this call.

Import `Route` from the package root to constrain a route argument. For a route type `R`, `ArgumentsOf<R>` gives the argument tuple and `ResponseData<R>` gives the type of `data`. Use `GitHubResponse<ResponseData<R>>` for the whole response. Type-only imports add no runtime schemas to your bundle.

## Additional imports

Append the path to the package name. For example, import `graphql` from `@kjanat/effect-octokit/graphql`.

| Path                                                                       | Use                                                                                                                                                                        |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/actions`                                                                 | Configure a runner with `actionsLayer()` or `makeActionsClient()`. [Request and verify OIDC tokens](oidc.md) with `requestActionsOidcToken` and `makeActionsOidcVerifier`. |
| `/oidc`                                                                    | [Verify workload identities](oidc.md#accept-github-actions-and-gitlab-ci-publishers) with `makeWorkloadOidcVerifier`.                                                      |
| `/auth`                                                                    | Supply a token Effect with `layerWithTokenProvider`. Lookup failures become `GitHubError` values.                                                                          |
| `/rest`                                                                    | Look up `routes[id]`, validate requests and responses with `operation(id)` or decode webhook payloads with `webhookSchema`.                                                |
| `/rest/actions`, `/rest/checks`, `/rest/git`, `/rest/pulls`, `/rest/repos` | Import `operation` and `routes` for one REST resource.                                                                                                                     |
| `/rest/webhooks`                                                           | Import `webhookSchema` for payload validation.                                                                                                                             |
| `/transport`                                                               | Use `boundedErrorBody` to limit error diagnostics by byte count and time.                                                                                                  |
| `/etag`                                                                    | Use `makeInMemoryETagCache` for a local cache or `makeETagCache` for your own store.                                                                                       |
| `/graphql`                                                                 | Run `graphql(document, resultSchema, variables)` or stream a connection with `graphqlPages`.                                                                               |
| `/reads`                                                                   | [Batch repository, issue and pull request reads](reads.md) with `GitHubReads`. Install `graphql@^17` for `read.query`.                                                     |
| `/checks`                                                                  | Poll a pull request’s current head with `waitForPullRequestChecks`.                                                                                                        |
| `/files`                                                                   | Create, edit or delete a file with `updateTextFile`. A content function receives the current text and SHA. Return `null` to delete.                                        |
| `/enterprise`                                                              | Configure `enterpriseServerLayer` with the server origin. Use `enterpriseRequest` or `enterpriseCloudRequest` for enterprise endpoints.                                    |
| `/app`                                                                     | `makeApp`, `importAppPrivateKey`, `InstallationTokenStore` and [installation grant verification](apps.md#validate-a-scoped-grant).                                         |
| `/oauth`                                                                   | Use `makeOAuthApp`, `makeOAuthWebHandler` or `authenticateDevice` for user authorization.                                                                                  |
| `/webhooks`                                                                | Verify signed deliveries and register scoped listeners with `makeWebhooks`.                                                                                                |
| `/middleware/web`                                                          | Route webhook requests with `webhooksHandler`.                                                                                                                             |
| `/middleware/node`                                                         | Serve a web handler through `nodeHandler`.                                                                                                                                 |
| `/middleware/lambda`                                                       | Serve a web handler through `lambdaHandler`.                                                                                                                               |

See [authentication](authentication.md) for layer setup and [batching](reads.md) for sharing reads across independent consumers.
