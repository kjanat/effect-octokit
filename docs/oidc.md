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

The verifier checks the RS256 signature against [GitHub’s published keys](https://token.actions.githubusercontent.com/.well-known/openid-configuration), issuer, audience, timestamps and repository. It requires integer timestamps and uses the signed validity times with zero clock tolerance. This repository-bound verifier always requires both `workflow_ref` and `workflow_sha`. It enforces exact matches for each optional constraint you set. `workflowRef` matches `workflow_ref`. For a reusable workflow, also check `job_workflow_ref` in the verified claims.

Cloudflare ties network I/O to the request that starts it. Register verification with [`ctx.waitUntil`](https://developers.cloudflare.com/workers/runtime-apis/context/#waituntil) before returning the response promise. This gives a shared key fetch time to finish if the initiating caller disconnects while another request is waiting.

Each verifier shares concurrent key requests and caches GitHub’s keys for up to five minutes. It respects shorter cache lifetimes and refuses redirects. The resolver waits at least 30 seconds between request starts, including after a failed request or when a new key ID appears. An unknown key during this interval produces `UnknownKey` while the cached set is fresh. The repository-bound verifier reports `ActionsOidcError` with `KeyRequestFailed` when a refresh cannot run or the key set is malformed, ambiguous or unsuitable. Both Actions verifiers accept a custom `fetch` function for testing.

## Authorize Actions identities with claim policies

Use `makeActionsOidcIdentityVerifier` to verify GitHub’s pinned issuer and your audience once, then evaluate the verified claims against your application’s policies. `ActionsOidcClaims` is the provider schema and the type of the decoded claims. The identity also carries the original `signedClaims`, including custom properties and future fields.

GitHub’s [OIDC reference](https://docs.github.com/en/actions/reference/security/oidc#oidc-token-claims) describes the caller’s `workflow_ref` and `workflow_sha`. Its [example token](https://docs.github.com/en/actions/concepts/security/openid-connect#understanding-the-oidc-token) omits both and identifies the called reusable workflow with `job_workflow_ref`. The provider schema treats each caller field as independently optional. The verifier leaves missing caller fields unset even when the token identifies a called workflow. Require the fields your policy depends on, as in the release example below.

Conditions use GitHub’s wire claim names. Use a value for an exact match, an array for membership, `{ presence: 'required' }` or `{ presence: 'absent' }` for presence checks, and `{ test: predicate }` for a typed value predicate. A value condition requires the claim to be present. All conditions in one policy must pass. Compose policies with Effect’s `Predicate.and` and `Predicate.or`.

```ts
import { actionsOidcPolicy, makeActionsOidcIdentityVerifier } from '@kjanat/effect-octokit/actions';
import { Effect, Predicate } from 'effect';

const verify = await Effect.runPromise(
  makeActionsOidcIdentityVerifier({
    audience: 'https://worker.example.com/deploy',
  }),
);

const release = actionsOidcPolicy({
  repository_owner_id: '6353477',
  repository_visibility: 'public',
  ref_type: 'tag',
  ref_protected: 'true',
  runner_environment: 'github-hosted',
  environment: 'production',
  event_name: ['push', 'workflow_dispatch'],
  workflow_ref: { test: (ref) => ref.startsWith('example/project/.github/workflows/publish.yml@refs/tags/') },
  workflow_sha: { presence: 'required' },
});
const automation = actionsOidcPolicy({
  job_workflow_ref: {
    test: (ref) => ref.startsWith('example/automation/.github/workflows/release.yml@'),
  },
  repo_property_team: 'release-engineering',
});
const acceptsRelease = Predicate.and(release, automation);

export function authorizeRelease(token: string) {
  return verify(token).pipe(
    Effect.match({
      onFailure: (error) => (error.reason === 'JwksUnavailable' ? 503 : 401),
      onSuccess: (identity) => (acceptsRelease(identity.claims) ? 200 : 403),
    }),
  );
}
```

`head_ref` and `base_ref` can be empty strings outside pull requests. ID and run counter claims are strings. GitHub sends repository property values as strings, including boolean values and comma-separated selections. The verifier treats `sub` as the signed string so default, customized and immutable subjects can all be matched exactly. [GitHub claims and subject formats](https://docs.github.com/en/actions/reference/security/oidc)

Discovery lists all 36 claim names modeled by the schema. It gives no presence guarantees. Conditional fields and additional fields whose presence GitHub does not specify remain optional. `issuer_scope`, `enterprise`, `enterprise_id` and `environment_node_id` use opaque strings when present. Run `bun tools/check-actions-oidc-discovery.ts` to compare the checked-in snapshot with GitHub’s current claim list, issuer, JWKS URL and signing algorithms. Verification and ordinary tests use configured URLs and offline fixtures. [Discovery document](https://token.actions.githubusercontent.com/.well-known/openid-configuration)

## Accept GitHub Actions and GitLab CI publishers

Use `makeWorkloadOidcVerifier` from `@kjanat/effect-octokit/oidc` for the strict workload identity profile. It works independently of the GitHub client. The Effect adapter uses `micro509/jose` for signature verification, remote key resolution and refresh.

Declare each provider once with its trusted issuer, JWKS URL and claims schema. Create the verifier once so publishers from the same issuer reuse its key resolver. Unknown issuers fail before key lookup. The verifier requires an RS256 signature and key ID. The JWT type header may be absent or exactly `JWT`. It checks the signed issuer, a single exact audience string and the required `sub`, `jti`, `iat`, `nbf` and `exp` claims. It accepts finite numeric timestamps and requires expiration after issuance. Set a positive maximum age and optional clock tolerance in seconds.

The returned `provider` narrows `claims` to that provider’s decoder output. The result also contains verified standard `metadata`, which you can use for replay checks even when the provider decoder projects or transforms fields. The separate `signedClaims` field carries the original signed payload, including claims omitted by the projection. Supply the repository or project ID from your application’s publisher record.

```ts
import { ActionsOidcClaims } from '@kjanat/effect-octokit/actions';
import { makeWorkloadOidcVerifier } from '@kjanat/effect-octokit/oidc';
import { Effect, Schema } from 'effect';

const github = 'https://token.actions.githubusercontent.com';
const gitlab = 'https://gitlab.com';
const text = Schema.NonEmptyString;
const clockToleranceSeconds = 5;
const verify = await Effect.runPromise(
  makeWorkloadOidcVerifier({
    audience: 'https://registry.example.com/submit',
    maxAgeSeconds: 600,
    clockToleranceSeconds,
    issuers: {
      github: {
        issuer: github,
        jwksUrl: `${github}/.well-known/jwks`,
        claims: ActionsOidcClaims,
      },
      gitlab: {
        issuer: gitlab,
        jwksUrl: `${gitlab}/oauth/discovery/keys`,
        claims: Schema.Struct({
          projectPath: text,
          projectId: text,
          jobProjectPath: text,
          jobProjectId: text,
          refPath: text,
          configRef: text,
        }).pipe(
          Schema.encodeKeys({
            projectPath: 'project_path',
            projectId: 'project_id',
            jobProjectPath: 'job_project_path',
            jobProjectId: 'job_project_id',
            refPath: 'ref_path',
            configRef: 'ci_config_ref_uri',
          }),
        ),
      },
    },
  }),
);

interface Submission {
  provider: 'github' | 'gitlab';
  project: string;
  projectId: string;
  ref: string;
}

export function authorizePublisher(token: string, submission: Submission) {
  const { project, projectId, ref } = submission;
  return verify(token).pipe(
    Effect.map(({ provider, claims, metadata }) => {
      if (provider !== submission.provider) return undefined;
      const authorized =
        provider === 'github'
          ? claims.repository === project &&
            claims.repository_id === projectId &&
            claims.ref === ref &&
            claims.workflow_ref === `${project}/.github/workflows/publish.yml@${ref}`
          : claims.jobProjectPath === project &&
            claims.projectPath === project &&
            claims.jobProjectId === projectId &&
            claims.projectId === projectId &&
            claims.refPath === ref &&
            claims.configRef === `gitlab.com/${project}//.gitlab-ci.yml@${ref}`;
      return authorized
        ? { replayKey: [metadata.iss, metadata.jti], replayUntil: metadata.exp + clockToleranceSeconds }
        : undefined;
    }),
  );
}
```

Accept the submission only after authorization succeeds and your replay store atomically records the issuer and token ID. Keep the replay entry through the returned timestamp.

## Handle identity verification failures

Both `makeActionsOidcIdentityVerifier` and `makeWorkloadOidcVerifier` use `OidcVerificationError` from `@kjanat/effect-octokit/oidc` for configuration and verification failures. The repository-bound `makeActionsOidcVerifier` retains its existing `ActionsOidcError` contract.

`OidcVerificationError.reason` distinguishes `JwksUnavailable`, `MalformedJwks`, `UnknownKey`, `AmbiguousKey`, `UnsuitableKey` and `KeyResolutionFailed` from configuration and token failures. Use `JwksUnavailable` for bounded retries when an issuer may recover. The underlying resolver uses the same reason for transport failures, timeouts, unsuccessful HTTP responses, refused redirects and cooldown, so a retry may keep returning that reason. `KeyResolutionFailed` covers failures the underlying resolver cannot classify more precisely. An interrupted verification cancels the shared key request once its last waiter leaves.

## Handle retries and replay

For Actions, match the expected run, attempt and SHA. For single-use tokens, atomically record the issuer and `jti` through the verifier’s acceptance window and reject reuse. For the Actions verifier, that window ends at `exp`. A retry with a fresh token has a different `jti` and may still request the same work.

Deduplicate the callback separately with a stable key such as repository ID, run ID, operation and target. Include the attempt only if reruns should repeat the action. Commit local changes and the completion record in one transaction. For external work, claim a pending record with a lease and pass the key to the downstream service. Require the downstream service to enforce that idempotency key across retries. After success, atomically mark the record complete only if the lease ID still matches and the lease is unexpired. A worker that lost its lease must leave its successor’s record untouched. On retry, return the saved result or reconcile an expired pending record with the downstream service before resuming. A failed attempt must not leave a permanent claim.
