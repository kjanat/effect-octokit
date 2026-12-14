# Work with GitHub from Effect

Choose a workflow by the event that starts it. Each guide shows the imports, credentials and Effect program for that step.

## Run in GitHub Actions

When a job starts, [read the runner’s API URL and token](authentication.md#run-in-github-actions) so the same script can run against GitHub.com and your own server.

## Connect to GitHub Enterprise Server

For a self-hosted instance, [configure the server URL and API version](enterprise.md) before calling shared REST routes or Enterprise administration endpoints.

## Wait for a pull request's checks

Before acting on a pull request, [wait for its checks and commit statuses](checks.md). Use the SHA in the result to identify the revision you checked.

## Update a text file

To commit a generated document or configuration change, [compute the new contents from the current file](files.md). Returning unchanged text avoids an extra commit.

## Read several things in one request

When multiple components need data about the same repository, [batch their field selections](reads.md) so each component receives only the fields it asked for.

### Bring a typed GraphQL query

If you already have an Effect query operation, [pass the query and its variables to GitHubReads](reads.md) to share compatible lookups.

## Validate a REST operation

For requests with external input, [validate the parameters and response with Effect Schema](upstream/rest/README.md#validate-a-rest-operation).

## Query GraphQL

When you need a custom selection or a mutation, [send a GraphQL document with a result schema](graphql.md).

## Read repositories as a GitHub App

To work on behalf of an installation, [create an installation client and stream its repositories](apps.md).

## Sign in a user

When a person authorizes your application, [exchange the OAuth code for a user grant](oauth.md).

## Receive a signed webhook

When GitHub calls your server, [verify the original request body and dispatch the event](webhooks.md).
