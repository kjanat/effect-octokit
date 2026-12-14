# REST operations

## Choose a request method

Each entry pairs an operation ID with an HTTP route. Keep the route as a string literal so TypeScript can infer the request parameters and response data.

| Goal                                             | Call                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------- |
| Read one repository                              | `github.request('GET /repos/{owner}/{repo}', params)`                           |
| Validate both parameters and response at runtime | `operation('repos/get').execute(params)` from `@kjanat/effect-octokit/rest`     |
| Iterate over a repository’s open pull requests   | `github.items('GET /repos/{owner}/{repo}/pulls', { ...params, state: 'open' })` |

Use `github.raw` for a route outside the reference. Its response data defaults to `unknown`. Passing a type argument to `raw` only changes the static type.

## Supply parameters

For example, `GET /repos/{owner}/{repo}` corresponds to `repos/get`. Both calls accept `{ owner: 'Effect-TS', repo: 'effect' }`. See the [request example](../../start.md) and [schema example](#validate-a-rest-operation).

When a request body can take multiple shapes or a body field shares a name with a path parameter, pass the whole payload as `body`. For example, `issues/add-labels` accepts `{ owner, repo, issue_number, body: ["bug"] }`.

The validated operation rejects unexpected request fields before sending the request. A partial response can fail decoding if it omits required fields. Use `github.request` for per-request headers such as `headers: { accept: 'application/vnd.github.raw+json' }`.

This reference follows [GitHub’s REST API description](https://github.com/github/rest-api-description/blob/0c949b6ae5e662b4f8bbb697f0a73bb543e400fc/descriptions/api.github.com/api.github.com.2026-03-10.json) for version `2026-03-10`. Check [GitHub’s REST documentation](https://docs.github.com/en/rest) for permissions and supported media types.

## Validate a REST operation

Use `operation` for runtime checks at both ends of a request. It decodes parameters before sending the request and decodes the response body before returning. A decoding failure produces a `SchemaError`.

For a Worker that only calls repository operations, import `operation` from `@kjanat/effect-octokit/rest/repos`. TypeScript restricts the operation ID to that resource, and the bundle includes only its routes and the schemas they use.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { operation } from '@kjanat/effect-octokit/rest/repos';
import { Effect } from 'effect';

const getRepo = operation('repos/get');
const { data } = await Effect.runPromise(
  getRepo.execute({ owner: 'Effect-TS', repo: 'effect' }).pipe(Effect.provide(GitHub.layer())),
);
console.log(data.full_name);
```

Each operation exposes its `route`, `parameters` schema and `response` schema. Use the latter to decode a saved response offline.

## Choose a validation import

The `/rest/actions`, `/rest/checks`, `/rest/git`, `/rest/pulls` and `/rest/repos` entry points each export `operation` and `routes`. For example, `routes['repos/get']` gives you the route for `github.request`. Import `webhookSchema` from `@kjanat/effect-octokit/rest/webhooks` to validate [webhook deliveries](../../webhooks.md) separately.

Use `@kjanat/effect-octokit/rest` for the complete catalog. If you only need TypeScript inference, `github.request` accepts typed routes directly and skips runtime schema validation.
