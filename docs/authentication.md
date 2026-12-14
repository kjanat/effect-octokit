# Authenticate requests

Choose the layer that supplies credentials for your program.

| Credential                                 | How to supply it                             |
| ------------------------------------------ | -------------------------------------------- |
| Public access                              | `GitHub.layer()`                             |
| Token in `GITHUB_TOKEN`                    | `GitHub.layerConfig()`                       |
| String or redacted token already in memory | `GitHub.layerToken(token)`                   |
| GitHub App installation                    | [`app.installationLayer(id)`](apps.md)       |
| User authorization                         | [`GitHub.layerToken(grant.token)`](oauth.md) |

## Read a token for each request

`GitHub.layerConfig()` reads its token when the client starts. Use `layerWithTokenProvider` when the credential can change while the client is running. This example reads a token from Effect Config on each attempt and prints the authenticated login.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { layerWithTokenProvider } from '@kjanat/effect-octokit/auth';
import { Config, Effect } from 'effect';

const login = Effect.gen(function* () {
  const github = yield* GitHub;
  return (yield* github.request('GET /user')).data.login;
});
const provider = Effect.gen(function* () {
  return yield* Config.Redacted('GITHUB_TOKEN');
});
console.log(await Effect.runPromise(login.pipe(Effect.provide(layerWithTokenProvider(provider)))));
```

A failed lookup produces a [`GitHubError`](failures.md) before the request leaves the client. A provider returning `undefined` supplies no token. Dynamic credentials also affect [which reads can share a request](reads.md).

## Run in GitHub Actions

Expose the workflow token as `GITHUB_TOKEN` in the step running this script. The runner supplies `GITHUB_REPOSITORY` as `owner/repo`. This example reads the default branch of the repository that triggered the workflow.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { actionsLayer } from '@kjanat/effect-octokit/actions';
import { Config, Effect } from 'effect';

const branch = Effect.gen(function* () {
  const [owner, repo] = (yield* Config.String('GITHUB_REPOSITORY')).split('/');
  const github = yield* GitHub;
  const { data } = yield* github.request('GET /repos/{owner}/{repo}', { owner, repo });
  return data.default_branch;
});
console.log(await Effect.runPromise(branch.pipe(Effect.provide(actionsLayer()))));
```

`actionsLayer()` reads `GITHUB_API_URL` when it acquires the client and falls back to `https://api.github.com`. Pass `baseUrl` to override the runner’s URL.
