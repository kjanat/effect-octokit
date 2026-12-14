# Verify a GitHub Actions workflow with OIDC

Use an OpenID Connect token when a workflow calls your service. The token identifies the job. To call the GitHub API from the job, use [the Actions layer](authentication.md#run-in-github-actions).

## Request a token in the workflow

Give the job [`id-token: write` permission](https://docs.github.com/en/actions/reference/security/oidc) and choose an audience unique to the receiving service. Replace the example URL in both programs.

```ts
import { requestActionsOidcToken } from '@kjanat/effect-octokit/actions';
import { Effect, Redacted } from 'effect';

const endpoint = 'https://worker.example.com/notify';
const token = await Effect.runPromise(requestActionsOidcToken(endpoint));
const response = await fetch(endpoint, {
  method: 'POST',
  redirect: 'error',
  headers: { authorization: `Bearer ${Redacted.value(token)}` },
});
if (!response.ok) throw new Error(`Callback failed with HTTP ${response.status}`);
```

The helper reads `ACTIONS_ID_TOKEN_REQUEST_URL` and `ACTIONS_ID_TOKEN_REQUEST_TOKEN` through Effect Config. It sends the runner credential only to HTTPS subdomains of `actions.githubusercontent.com` on the default port. Keep the ID token redacted until you set the authorization header.

## Check the caller on a Worker

Install the optional peer with `npm install micro509@^0.20.0` in the service that verifies tokens. If the peer is missing, `makeActionsOidcVerifier` fails with `ActionsOidcError` and reason `MissingDependency`. The runner can request tokens with Effect alone.

Create one verifier per trust policy at module scope. Replace the repository name, numeric repository ID, branch and workflow path with your trusted values. Keep those values in server configuration. Any workflow with OIDC permissions can request the same audience.

```ts
import { makeActionsOidcVerifier } from '@kjanat/effect-octokit/actions';
import { Effect } from 'effect';

const verify = await Effect.runPromise(
  makeActionsOidcVerifier({
    audience: 'https://worker.example.com/notify',
    repository: 'example/project',
    repositoryId: '123456',
    ref: 'refs/heads/main',
    workflowRef: 'example/project/.github/workflows/notify.yml@refs/heads/main',
  }),
);

export default {
  async fetch(request: Request) {
    const header = request.headers.get('authorization');
    if (!header?.startsWith('Bearer ')) return new Response(null, { status: 401 });
    return Effect.runPromise(
      verify(header.slice(7)).pipe(
        Effect.match({
          onFailure: (error) =>
            new Response(null, { status: error.reason === 'KeyRequestFailed' ? 503 : 401 }),
          onSuccess: (claims) =>
            claims.event_name === 'push'
              ? Response.json({ run: claims.run_id, commit: claims.sha })
              : new Response(null, { status: 403 }),
        }),
      ),
    );
  },
};
```

The verifier checks the RS256 signature against [GitHub’s published keys](https://token.actions.githubusercontent.com/.well-known/openid-configuration), issuer, audience, timestamps and repository. It enforces exact matches for each optional constraint you set. `workflowRef` matches `workflow_ref`. For a reusable workflow, also check `job_workflow_ref` in the verified claims.

Each verifier shares concurrent key requests and caches GitHub’s keys for up to five minutes. It respects shorter cache lifetimes and refuses redirects. The resolver waits at least 30 seconds between request starts, including after a failed request or when a new key ID appears. An unknown key during this interval produces `UnknownKey` while the cached set is fresh. An unavailable or expired set produces `KeyRequestFailed` when a refresh cannot run. Both helpers accept a custom `fetch` function for testing.

An ID token can be presented multiple times before expiry. For a single-use callback, match the expected run, attempt and SHA and atomically record the token’s `jti` until `exp` before performing the action.
