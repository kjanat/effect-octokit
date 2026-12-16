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

Create one verifier per trust policy at module scope. Replace the repository name, numeric repository ID, branch and workflow path with your trusted values. Store those values in server configuration. Any workflow with OIDC permissions can request the same audience.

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
  async fetch(request: Request, _env: unknown, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    const header = request.headers.get('authorization');
    if (!header?.startsWith('Bearer ')) return new Response(null, { status: 401 });
    const result = Effect.runPromise(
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
    ctx.waitUntil(result);
    return result;
  },
};
```

The verifier checks the RS256 signature against [GitHub’s published keys](https://token.actions.githubusercontent.com/.well-known/openid-configuration), issuer, audience, timestamps and repository. It enforces exact matches for each optional constraint you set. `workflowRef` matches `workflow_ref`. For a reusable workflow, also check `job_workflow_ref` in the verified claims.

Cloudflare ties network I/O to the request that starts it. Register verification with [`ctx.waitUntil`](https://developers.cloudflare.com/workers/runtime-apis/context/#waituntil) before returning the response promise. This gives a shared key fetch time to finish if the initiating caller disconnects while another request is waiting.

Each verifier shares concurrent key requests and caches GitHub’s keys for up to five minutes. It respects shorter cache lifetimes and refuses redirects. The resolver waits at least 30 seconds between request starts, including after a failed request or when a new key ID appears. An unknown key during this interval produces `UnknownKey` while the cached set is fresh. An unavailable or expired set produces `KeyRequestFailed` when a refresh cannot run. Both helpers accept a custom `fetch` function for testing.

## Accept GitHub Actions and GitLab CI publishers

Use `makeOidcVerifier` from `@kjanat/effect-octokit/oidc` when you accept several publishers. Configure the issuer and JWKS URL for each provider on the server. Create the verifier once so all publishers from one issuer reuse its key resolver.

The verifier rejects an unknown issuer before fetching keys. It checks RS256 against the selected issuer’s own keys, verifies the signed issuer, requires a single exact audience string and checks `sub`, `jti`, `iat`, `nbf` and `exp`. The positive maximum age and optional clock tolerance are in seconds. The expiration must be later than issuance.

Supply a claims schema for the identity fields your authorization uses. This example compares the signed identity, ref and workflow or CI configuration with the expected publisher. Resolve the repository or project ID from your application’s publisher record.

```ts
import { makeOidcVerifier, OidcClaims } from '@kjanat/effect-octokit/oidc';
import { Effect, Schema } from 'effect';

const github = 'https://token.actions.githubusercontent.com';
const gitlab = 'https://gitlab.com';
const text = Schema.NonEmptyString;
const verify = await Effect.runPromise(
  makeOidcVerifier({
    audience: 'https://registry.example.com/submit',
    issuers: [
      { issuer: github, jwksUrl: `${github}/.well-known/jwks` },
      { issuer: gitlab, jwksUrl: `${gitlab}/oauth/discovery/keys` },
    ],
    maxAgeSeconds: 600,
    clockToleranceSeconds: 5,
    claims: Schema.Union([
      Schema.Struct({
        ...OidcClaims.fields,
        iss: Schema.Literal(github),
        repository: text,
        repository_id: text,
        ref: text,
        workflow_ref: text,
      }),
      Schema.Struct({
        ...OidcClaims.fields,
        iss: Schema.Literal(gitlab),
        project_path: text,
        project_id: text,
        job_project_path: text,
        job_project_id: text,
        ref_path: text,
        ci_config_ref_uri: text,
      }),
    ]),
  }),
);

interface Submission {
  provider: 'github' | 'gitlab';
  project: string;
  projectId: string;
  ref: string;
}

export function acceptsPublisher(token: string, submission: Submission) {
  const { provider, project, projectId, ref } = submission;
  return verify(token).pipe(
    Effect.map((claims) =>
      claims.iss === github
        ? provider === 'github' &&
          claims.repository === project &&
          claims.repository_id === projectId &&
          claims.ref === ref &&
          claims.workflow_ref === `${project}/.github/workflows/publish.yml@${ref}`
        : provider === 'gitlab' &&
          claims.job_project_path === project &&
          claims.project_path === project &&
          claims.job_project_id === projectId &&
          claims.project_id === projectId &&
          claims.ref_path === ref &&
          claims.ci_config_ref_uri === `gitlab.com/${project}//.gitlab-ci.yml@${ref}`,
    ),
  );
}
```

Accept the submission only on a successful `true` result. For a service that trusts one GitHub repository, use `makeActionsOidcVerifier` with that repository’s constraints.

## Handle retries and replay

Match the expected run, attempt and SHA. For single-use tokens, atomically record `jti` until `exp` and reject reuse. A retry with a fresh token has a different `jti` and may still request the same work.

Deduplicate the callback separately with a stable key such as repository ID, run ID, operation and target. Include the attempt only if reruns should repeat the action. Commit local changes and the completion record in one transaction. For external work, claim a pending record with a lease and pass the key to the downstream service. Require the downstream service to enforce that idempotency key across retries. After success, atomically mark the record complete only if the lease ID still matches and the lease is unexpired. A worker that lost its lease must leave its successor’s record untouched. On retry, return the saved result or reconcile an expired pending record with the downstream service before resuming. A failed attempt must not leave a permanent claim.
