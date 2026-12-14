# REST operations

Use the HTTP route with `github.request` to infer the request parameters and response data. For runtime validation with Effect Schema, import `operation` from `@kjanat/effect-octokit/rest` and use the GitHub operation ID.

For example, `GET /repos/{owner}/{repo}` corresponds to `repos/get`. Both calls accept `{ owner: 'Effect-TS', repo: 'effect' }`. See the [request example](../../start.md) and [schema example](../../native-workflows.md#validate-a-rest-operation).

When a request body can take multiple shapes or a body field shares a name with a path parameter, pass the whole payload as `body`. For example, `issues/add-labels` accepts `{ owner, repo, issue_number, body: ["bug"] }`.

The SDK derives the [route map](../../../src/generated/routes.ts) from [GitHub’s REST API description](https://github.com/github/rest-api-description/blob/0c949b6ae5e662b4f8bbb697f0a73bb543e400fc/descriptions/api.github.com/api.github.com.2026-03-10.json). Check [GitHub’s REST documentation](https://docs.github.com/en/rest) for permissions, supported media types and examples.
