# Feature coverage

The SDK implements GitHub workflows directly. This checklist maps the features of the previous client and its optional packages to their Effect equivalents. Each row names the local test that exercises the behavior. Run `bun test test` from the repository root.

| Feature                          | SDK coverage                                                                                                                               | Test under `test/`                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| REST requests and responses      | `request` infers parameters and data. `raw` accepts additional routes. The client supports JSON, uploads, downloads and response metadata. | `http/client.test.ts`                                |
| Network configuration            | Effect HTTP client or custom fetch, API version, request headers, cancellation and credential handling on redirects                        | `http/client.test.ts`                                |
| Request and response hooks       | `beforeRequest` and `afterResponse` run Effects.                                                                                           | `extensions/files.test.ts`                           |
| Rate limits and retries          | Per-client pacing and bounded retries for eligible reads. A throttled write fails without automatic replay.                                | `http/client.test.ts`                                |
| REST pagination                  | `pages` and `items` follow links on demand and reject cycles and foreign destinations.                                                     | `http/client.test.ts`                                |
| REST endpoint methods            | `operation(id)` supplies runtime schemas and executes the request through `GitHub`.                                                        | `generated/rest.test.ts`                             |
| GraphQL queries and mutations    | Schema decoding, variables, errors with partial data, forward and backward cursor streams                                                  | `queries/graphql.test.ts`                            |
| Shared reads                     | `GitHubReads` combines concurrent projections and compatible typed queries within a credential boundary.                                   | `queries/reads.test.ts`                              |
| Pull request checks              | Poll check runs and commit statuses, tracking head changes.                                                                                | `queries/checks.test.ts`                             |
| Token authentication and Actions | Anonymous clients, fixed and dynamic credentials, runner configuration and injected transports                                             | `http/client.test.ts`, `credentials/clients.test.ts` |
| GitHub Apps                      | JWT signing, installation tokens and their expiry, installation and repository streams, webhook clients and installation URLs              | `credentials/clients.test.ts`                        |
| OAuth web and device flows       | Login, callback verification, device polling, user clients, token management and scoped events                                             | `authorization/oauth.test.ts`                        |
| Webhooks                         | Signatures, secret rotation, optional payload validation, action filters and scoped listeners                                              | `events/webhooks.test.ts`                            |
| HTTP middleware                  | Web requests, Node servers and Lambda events, including redirects and delayed acknowledgment                                               | `events/middleware.test.ts`                          |
| Enterprise Server and Cloud      | Server URL configuration and enterprise operations, including management endpoints                                                         | `extensions/enterprise.test.ts`                      |
| Repository files                 | Read the current SHA, compute a text edit and write or delete a file.                                                                      | `extensions/files.test.ts`                           |

## Limits of this checklist

- The [REST reference](upstream/rest/README.md) reflects a pinned GitHub description. Strict decoding requires the fields GitHub marks as required. A partial response or shortened example can fail validation. The generated tests check schema availability across the specification and run selected requests against fixtures. They do not call every operation on GitHub.
- The retry policy applies per request. Applications that need a shared quota across workers must coordinate that quota themselves.
- The [host checks](../test/host/README.md) separate local fixtures from live Enterprise Server and Lambda checks. Passing the fixture suite alone gives no evidence about a deployed host.
- The [migration guide](public-api.md#migrate-from-02-or-01) covers the removal of client wrappers, plugins and namespace aliases.
