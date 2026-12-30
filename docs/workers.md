# Use GitHub from Cloudflare Workers

Pass the token from your Worker’s secret binding to `GitHub.layerToken(env.GITHUB_TOKEN)`. If a GitHub Actions job calls your Worker, [verify its OIDC token](oidc.md) before accepting the job. Use a separate credential for requests to the GitHub API.

## Choose what to bundle

- For typed REST calls, import `GitHub` from `@kjanat/effect-octokit`. The endpoint types disappear at build time.
- For runtime validation, import `operation` from a [resource entry point](public-api.md#additional-imports) such as `@kjanat/effect-octokit/rest/repos`. Use `/rest` when you need the full catalog.
- For [signed webhook deliveries](webhooks.md), use `/webhooks` and `/middleware/web`. Import `webhookSchema` from `/rest/webhooks` to validate payloads.
- Use `/actions` to [verify Actions OIDC tokens](oidc.md) and `/app` to [sign GitHub App JWTs](apps.md). Bundling only the package root leaves `micro509` out of your Worker.
- [GraphQL requests](graphql.md) and [batched repository reads](reads.md) use the standard installation. Only `read.query` needs the optional `graphql` parser.
- For a public file at a known commit, import `publicFileAtCommit` from `@kjanat/effect-octokit/files`. The same function is available from `/refs`, but Wrangler can include the Git WebAssembly module through that entry point. Use `/refs` when you also need Git operations such as `listRefs`.

## Reuse credentials and responses

Keep an imported signing key local to the isolate. For a [GitHub App](apps.md), provide `InstallationTokenStore` when you create the App to reuse unexpired installation tokens across instances. Restrict store access to the code that needs the credentials. [Workers KV](https://developers.cloudflare.com/kv/concepts/how-kv-works/) can serve stale values after invalidation. Route reads and invalidations for the same installation through one [Durable Object](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) when callers need consistent storage.

For repeated GETs, pass an [ETag cache](conditional-requests.md) to the layer. Keep cached responses private, since they can contain repository contents. Use a separate store for installation tokens.

## Schedule retries in a Workflow

Let the Workflow own the retry schedule. Keep the client’s `retries` at zero and return a small, [serializable result](https://developers.cloudflare.com/workflows/build/rules-of-workflows/) from each attempt. Save this helper as `repository.ts`.

```ts
import { GitHub } from '@kjanat/effect-octokit';
import { Effect } from 'effect';

export function readDefaultBranch(token: string, attempt: number) {
  return Effect.runPromise(
    Effect.gen(function* () {
      const github = yield* GitHub;
      return yield* github.request('GET /repos/{owner}/{repo}', {
        owner: 'Effect-TS',
        repo: 'effect',
      });
    }).pipe(
      Effect.provide(GitHub.layerToken(token)),
      Effect.match({
        onSuccess: ({ data }) => ({ branch: data.default_branch }),
        onFailure: (error) => ({ failure: error.toWorkflowFailure(attempt) }),
      }),
    ),
  );
}
```

In your Workflow module, import `readDefaultBranch` from `./repository` and `NonRetryableError` from `cloudflare:workflows`. Put this loop inside `run(event, step)`. Set the step retry limit to zero so only this loop retries typed failures. Exceptions and timeouts end the step. The client doubles fallback delays after each failed attempt and honors explicit server delays unchanged.

```js
for (let attempt = 1; attempt <= 3; attempt++) {
  const result = await step.do(
    `Read repository ${attempt}`,
    { retries: { limit: 0, delay: '1 second' } },
    async () => {
      const response = await readDefaultBranch(this.env.GITHUB_TOKEN, attempt);
      if ('failure' in response && (!response.failure.isRetryable || attempt === 3)) {
        throw new NonRetryableError(response.failure.kind);
      }
      return response;
    },
  );
  if ('branch' in result) return result.branch;
  await step.sleep(`Wait for GitHub ${attempt}`, result.failure.retryAfterMs ?? 1000);
}
```

[Cloudflare Workflows](https://developers.cloudflare.com/workflows/build/sleeping-and-retrying/) stops retrying a step that throws `NonRetryableError`. Call [`step.sleep`](https://developers.cloudflare.com/workflows/build/workers-api/) outside the step callback with the delay in milliseconds. Use this pattern for reads. If a write loses its response, [check the remote state](failures.md) before sending it again.

## Publish GitHub tags and branches together

Use `@kjanat/effect-octokit/git-publish` for GitHub.com repositories with SHA-1 object IDs. GitHub has rejected annotated tag object IDs in GraphQL `updateRefs` with “Invalid object type tag, expected commit” ([issue #110](https://github.com/kjanat/effect-octokit/issues/110)). A tag's commit ID cannot preserve the annotation.

1. Call `createSignedTag(client, input, sign)` with a GitHub client, repository and tag fields, and an Effect callback that signs the exact UTF-8 payload and returns an ASCII-armored detached OpenPGP signature. The input takes `owner`, `repo`, `tag`, `commit`, `message` and `tagger: { name, email, seconds }`. Use whole Unix seconds. The helper creates the object through REST and checks its ID, tag name, direct commit target and GitHub verification.
2. Persist the returned `oid` and the complete update list before pushing. Use raw object IDs for all expectations. A null expectation requires an absent ref. The application decides which refs may move and whether the branch update is a fast-forward.
3. Pass your Ply module to `pushRefs`. The library uses the Worker's limits, an empty pack and one atomic transaction. All objects must already exist on GitHub. Give the installation token contents write permission. Historical changes to workflow files can also require workflows write permission.

```ts
import { pushRefs, type PushDriver } from '@kjanat/effect-octokit/git-publish';

export function publish<T, L>(
  ply: PushDriver<T, L>,
  token: string,
  tagOid: string,
  commit: string,
  previousAlias: string,
  previousBranch: string,
) {
  return pushRefs(ply, {
    owner: 'example',
    repo: 'widget',
    token,
    updates: [
      { ref: 'refs/tags/v1.2.3', expected: null, oid: tagOid },
      { ref: 'refs/tags/v1', expected: previousAlias, oid: commit },
      { ref: 'refs/heads/dist', expected: previousBranch, oid: commit },
    ],
  });
}
```

The caller supplies `import * as ply from 'ply'`. The integration tests use [this Ply revision](https://github.com/ivarvong/ply/tree/19912563f540228593df0c489082e5e2508e21e4) with the repository's `patches/ply.patch` to expose TypeScript sources and adapt stream types. Ply is a development dependency. Applications that already supply a compatible driver can reuse it.

After a timeout, interruption or `UnknownOutcome`, read the raw refs again before retrying. Pass the original updates and a map of full ref names to raw IDs into `classifyRefUpdates`. Use null only for confirmed absence. An omitted observation returns `unknown`. Treat `applied` as success, recheck policy before retrying `unchanged`, and stop on `conflict`. A snapshot describes the current state and cannot prove which writer produced it. Treat hook output in rejection messages as untrusted text.
