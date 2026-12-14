# GitHub for Effect

[Make your first request](start.md) to read a public repository without a token. You can reuse the same program for a private repository by changing the layer that supplies credentials.

## Choose how to read data

| Goal                          | Start here                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Call one endpoint             | [Find its REST route](upstream/rest/README.md) or [validate both sides of the request](upstream/rest/README.md#validate-a-rest-operation). |
| Process a large list          | [Stream individual records or whole pages](pagination.md).                                                                                 |
| Poll for changes              | [Use ETags to reuse an unchanged response](conditional-requests.md).                                                                       |
| Load several parts of a page  | [Batch repository, issue and pull request reads](reads.md).                                                                                |
| Select nested fields          | [Write a GraphQL query and decode its result](graphql.md).                                                                                 |
| Recover from a failed request | [Handle a 404, log a request ID and limit retries](failures.md).                                                                           |

## Automate a repository

- [Run in GitHub Actions](authentication.md#run-in-github-actions) or [connect to GitHub Enterprise Server](enterprise.md).
- [Verify a workflow’s identity with OIDC](oidc.md) before accepting a callback.
- [Handle rate limits in Cloudflare Workflows](workers.md).
- [Update a text file](files.md) or [wait for pull request checks](checks.md).
- [Read as a GitHub App](apps.md), [sign in a user](oauth.md) or [receive signed webhooks](webhooks.md).

The [SDK reference](public-api.md) covers configuration and imports.
