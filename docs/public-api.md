# SDK API and migration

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

The client accepts `baseUrl`, `apiVersion`, `userAgent`, `headers`, `beforeRequest` and `afterResponse`. Supply `httpClient` to use an existing Effect HTTP client, or `fetch` to substitute the fetch implementation. Set `retries` to opt into retries for transient GET and HEAD failures. To space out all request starts on one client, including retries and downloads, supply `minRequestInterval`, for example `GitHub.layer({ minRequestInterval: "1 second" })`.

## Send a request

- `github.request(route, params)` infers the parameters and response from a [REST route](upstream/rest/README.md). The response contains `data`, `status`, `headers` and `url`. Failures use [GitHubError](failures.md).
- `github.pages(route, params)` and `github.items(route, params)` return [streams](pagination.md) of responses and records respectively.
- `github.raw(route, params)` accepts a custom route and returns `unknown` data by default. `github.bodyStream(route, params)` streams response bytes.

## Additional imports

Append the path to the package name. For example, import `graphql` from `@kjanat/effect-octokit/graphql`.

| Path                 | Use                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `/rest`              | Validate inputs and results with `operation(id)`. Decode webhook payloads with `webhookSchema`.                                         |
| `/graphql`           | Run `graphql(document, resultSchema, variables)` or stream a connection with `graphqlPages`.                                            |
| `/reads`             | Share reads of repositories, issues, pull requests and typed queries through `GitHubReads`.                                             |
| `/checks`            | Poll a pull request’s current head with `waitForPullRequestChecks`.                                                                     |
| `/files`             | Create, edit or delete a file with `updateTextFile`. A content function receives the current text and SHA. Return `null` to delete.     |
| `/enterprise`        | Configure `enterpriseServerLayer` with the server origin. Use `enterpriseRequest` or `enterpriseCloudRequest` for enterprise endpoints. |
| `/app`               | Create a GitHub App with `makeApp` and select a client with `app.installation(id)`.                                                     |
| `/oauth`             | Use `makeOAuthApp`, `makeOAuthWebHandler` or `authenticateDevice` for user authorization.                                               |
| `/webhooks`          | Verify signed deliveries and register scoped listeners with `makeWebhooks`.                                                             |
| `/middleware/web`    | Route webhook requests with `webhooksHandler`.                                                                                          |
| `/middleware/node`   | Serve a web handler through `nodeHandler`.                                                                                              |
| `/middleware/lambda` | Serve a web handler through `lambdaHandler`.                                                                                            |

See the [workflow examples](native-workflows.md) for complete imports and layer setup.

## Migrate from 0.2 or 0.1

The SDK replaces the Octokit adapter with an independent GitHub client.

- **From 0.2**. Keep using `GitHub.layer()` and `github.request(route, params)` for typed REST calls. If you added a separate client for pagination, use `github.pages` or `github.items` on the same service.
- **From 0.1**. Replace named REST methods with typed routes or validated [operations](upstream/rest/README.md). Set `retries` and `minRequestInterval` on the layer if you need retries and request pacing.

For either version, replace `fromOctokit`, `layerFromOctokit` and `layerFromConstructor` with `makeGitHub` or a [GitHub layer](#configure-a-client). Remove plugin registration and any Octokit packages that your application no longer uses.

| Previous call or pattern                                      | Replacement                                                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `client.rest.repos.get(params)` or `client.repos.get(params)` | `github.request('GET /repos/{owner}/{repo}', params)`                                           |
| `client.graphql(document, variables)`                         | `graphql(document, resultSchema, variables)`                                                    |
| Collecting every page before processing it                    | `github.items(route, params).pipe(Stream.runForEach(processItem))`                              |
| `app.getInstallationOctokit(id)`                              | `app.installation(id)`                                                                          |
| `request` and `graphql` from `/standalone`                    | Use `github.request` and import `graphql` from `/graphql`.                                      |
| `updateTextFile` and `bindEnterprise` from `/plugins`         | Import `updateTextFile` from `/files` and configure `enterpriseServerLayer` from `/enterprise`. |
| Endpoint types from `/types`                                  | Import `Endpoints`, `Route` and `ResponseData` from the package root.                           |
| `authenticateDevice` from `/auth`                             | Import `authenticateDevice` from `/oauth`.                                                      |
| Request hooks installed by plugins                            | Provide `beforeRequest` and `afterResponse` effects or an Effect HTTP client.                   |

The SDK has no plugin loader or legacy REST aliases. The [coverage checklist](compatibility.md) describes which features have direct replacements.
