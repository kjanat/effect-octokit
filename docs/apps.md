# Read repositories as a GitHub App

Use `makeApp` to sign GitHub App JWTs with your private key. If another service signs your tokens, pass a `jwt` Effect to `makeApp` instead.

Set `GITHUB_APP_ID`, `GITHUB_PRIVATE_KEY` and `GITHUB_INSTALLATION_ID` to your App ID, PEM private key and the numeric installation ID you want to query. This example reads at most five repositories visible to that installation.

```ts
import { makeApp } from '@kjanat/effect-octokit/app';
import { Config, Effect, Stream } from 'effect';

const repositories = Effect.gen(function* () {
  const app = yield* makeApp({
    appId: yield* Config.String('GITHUB_APP_ID'),
    privateKey: yield* Config.Redacted('GITHUB_PRIVATE_KEY'),
  });
  const id = yield* Config.Number('GITHUB_INSTALLATION_ID');
  return yield* app.repositories(id).pipe(
    Stream.take(5),
    Stream.map(({ repository }) => repository.full_name),
    Stream.runCollect,
  );
});
console.log(Array.from(await Effect.runPromise(repositories)));
```

## Choose an installation

Use `app.installation(id)` for a client or `app.installationLayer(id)` to run a program that requires `GitHub`. You can also stream `app.installations` and work with the client that accompanies each installation.

After receiving a [verified webhook](webhooks.md), pass the event to `app.clientForWebhook(event)`. It selects the installation in the payload or returns the App client if the payload lacks an installation.

## Reuse installation tokens

Create the App once per process and reuse it across requests. Clients from the same App share a token for the same installation and scope. To restrict access, pass a scope such as `{ repositories: ['docs'], permissions: { contents: 'read' } }` as the second argument to `app.installation`.

The cache stops reusing tokens one minute before GitHub’s expiry time. Each caller checks the token deadline after the lookup finishes, including shared writes and cleanup of child tasks. If the deadline passes during that work, all waiting callers receive a `GitHubError`. A later call can mint a fresh token.

`installationToken`, `installation`, `installationLayer` and `invalidateInstallationToken` each take a snapshot of the request when called. Mutating a repository list or permissions object afterward cannot redirect a pending lookup or invalidation. Cache and network operations run when you execute the Effect. After revocation, run `app.invalidateInstallationToken(id, scope)` with the original scope so the next request fetches a fresh token.

## Validate a scoped grant

Pass a `StrictInstallationTokenRequest` with `verification: 'strict'` as the second argument. Select [1 to 500 repositories](https://docs.github.com/en/rest/apps/apps#create-an-installation-access-token-for-an-app) by IDs, names or pinned ID and full-name pairs. Pinned requests send the IDs to GitHub and check the returned ID-to-name pairing. Repository names are case-insensitive.

```ts
import type { GitHubApp, StrictInstallationTokenRequest } from '@kjanat/effect-octokit/app';
import { InstallationTokenGrantError } from '@kjanat/effect-octokit/app';
import { Console, Effect } from 'effect';

const request = {
  verification: 'strict',
  repositories: {
    by: 'identity',
    identities: [{ id: 123456, fullName: 'example/registry' }],
  },
  permissions: {
    organization_events: 'read',
    workflows: 'write',
    actions: 'read',
    repository_projects: 'admin',
  },
} satisfies StrictInstallationTokenRequest;

export function admissionCredentials(app: GitHubApp, installationId: number) {
  return {
    token: app
      .installationToken(installationId, request)
      .pipe(
        Effect.tapError((error) =>
          error instanceof InstallationTokenGrantError
            ? Console.error(error.toWorkflowFailure())
            : Effect.void,
        ),
      ),
    client: app.installation(installationId, request),
    layer: app.installationLayer(installationId, request),
    invalidate: app.invalidateInstallationToken(installationId, request),
  };
}
```

For ID-only checks, use `repositories: { by: 'id', ids: [123456, 789012] }`. For name checks, use `repositories: { by: 'name', names: ['registry', 'docs'] }`. Creating a client or building a layer checks the request shape. The App acquires a token only when an operation needs it.

### Authentication on strict clients

The App uses its JWT for the mint and the verified installation token for requests through `installation` and `installationLayer`. An explicit `Authorization` header in `clientOptions.headers` or request parameters fails with `AuthorizationOverride` before token acquisition. A `beforeRequest` hook can set other headers, but replacing or removing authorization stops that request before dispatch. A hook on the installation request runs after token acquisition, so a valid token may already be cached.

These checks apply to the request the SDK hands to the transport. Use trusted `fetch`, `httpClient` and cache adapters that preserve the supplied credentials. The SDK cannot verify what a custom transport sends to GitHub.

### Choose permissions

Request only the access the job needs. The example shows the four permission families in GitHub’s [`app-permissions` schema](https://github.com/github/rest-api-description/blob/0c949b6ae5e662b4f8bbb697f0a73bb543e400fc/descriptions/api.github.com/api.github.com.2026-03-10.json).

| Permission            | Allowed levels           |
| --------------------- | ------------------------ |
| `organization_events` | `read`                   |
| `workflows`           | `write`                  |
| `actions`             | `read`, `write`          |
| `repository_projects` | `read`, `write`, `admin` |

Strict requests require an explicit `permissions` object. Use `{}` to accept only an empty grant or GitHub’s implicit `metadata: read`. If you request `metadata` explicitly, its level must match. GitHub determines which permissions the installation can grant.

The SDK generates both TypeScript completions and runtime checks from the same GitHub.com REST version, `2026-03-10`. Setting `clientOptions.apiVersion` changes the request header and keeps the same local checks, including on Enterprise Server. For a newer permission, upgrade to an SDK whose generated definitions include it. A plain `InstallationScope` can forward other names and levels if you can forgo exact verification. Strict requests never fall back automatically.

### Handle a refusal

- Before any cache or HTTP access, strict validation reports `UnknownPermission` for an unrecognized name, `InvalidPermissionLevel` for an unsupported level and `InvalidScope` for a missing permissions object or an invalid selection.
- A GitHub HTTP refusal remains a `GitHubError` with its response status.
- A successful response must identify exactly the requested repositories and permissions. A grant for all repositories fails even if the listed repositories match. A different grant produces `RepositoryMismatch` or `PermissionMismatch`. Missing or malformed grant details produce `InvalidRepositoryGrant` or `InvalidPermissionGrant`. Neither cache accepts a rejected token.

A grant refusal is local. GitHub may already have issued a live token. The SDK discards it without returning it, retrying the mint or calling GitHub’s revocation endpoint. An explicit subsequent lookup can mint another token. Use `safeDiagnostic(error)` or `error.toWorkflowFailure()` to correlate the reason with GitHub’s `requestId` when available. They omit the token, grant details and other response headers.

Operators decide whether to revoke credentials at GitHub. Cache invalidation only removes local and shared entries. GitHub’s [installation token revocation endpoint](https://docs.github.com/en/rest/apps/installations#revoke-an-installation-access-token) requires the token itself. A request ID helps with investigation and cannot revoke a discarded token.

Equivalent strict requests reuse the same cache entry and can invalidate it. Each verification policy has its own entries in both caches. A plain scope continues to request restricted access with token and expiry checks. When you omit the scope, GitHub supplies the installation’s default access.

## Dispatch and request pacing

The SDK checks credentials after the request hook, conditional cache lookup and queue wait. App requests and both kinds of token mint use the signed JWT’s `exp`. Installation requests use GitHub’s expiry for a fresh token or the earlier deadline recorded by a shared store. If a deadline passes, the client obtains another credential and repeats preparation once, including the hook and queue. If that credential also expires, the client fails locally. This refresh never replays a write sent to GitHub. Design hooks to tolerate a second invocation.

The check covers the SDK bearer at the first handoff to the transport. If you supply an explicit authorization header or replace the bearer in a permissive hook, you own that credential’s lifetime. The SDK cannot account for redirect hops or delays inside a custom transport. A custom `jwt` Effect supplies only a secret. Its provider is responsible for freshness, including time spent in the queue.

Treat hooks and custom transports as trusted code. A signed request exposes its bearer credential. For strict mints, `beforeRequest` receives a bodyless view of the signed POST. It can add headers. Changing authorization, method, destination, query, fragment or body fails locally. The SDK sends the original scope.

For strict mints, `afterResponse` runs before decoding, grant validation and caching. It receives a separate response with the HTTP status, the unsigned POST URL and `x-github-request-id` when present. Both bodies are empty. If the transport returns metadata that a Web response cannot represent, such as status zero, the SDK returns a `GitHubError` before calling the hook. The hook can fail with a `GitHubError` to stop the installation operation and prevent caching. This cannot revoke a token GitHub already issued. A cache hit makes no mint request and skips this hook for the mint.

When upgrading, review any policy that reads the mint body or other headers. Fail closed if required metadata is unavailable. The hook cannot inspect the grant. Use strict scope verification for repository and permission checks.

Ordinary operations and permissive mints still expose raw responses to that hook before decoding. Avoid logging those responses.

`minRequestInterval` spaces request starts on one client. A request first waits for the queue permit. Once it holds the permit, it checks the next available start. If the bearer will expire by then, the request releases the permit before sleeping or refreshing. The SDK can start signing a fresh App JWT up to a minute before the projected start, once the previous JWT expires. Installation tokens can have very short lifetimes, so the SDK requests a replacement at the projected start itself. This gives another ready request a chance to go first. The replacement must pass the same admission check. Both mint paths and `app.client` share one queue. Each call to `app.installation` creates a separate queue for that client’s operations. Reuse a client to pace its traffic together. A read retry takes another turn. Redirects followed within a single attempt use that attempt’s turn.

App authorization, installation token lookups and invalidation inherit the Effect context supplied when you constructed the App. Caller overrides take precedence. Concurrent callers joining a lookup share the first caller’s result. If your store selects a namespace from the context, use the same namespace for lookup and invalidation.

### Avoid circular waits in hooks and storage adapters

Suppose installations A and B start minting independently. A’s response hook requests B’s token. B’s hook requests A’s token. Each mint needs its hook to finish before it can return a token.

The SDK tracks which installation operations are waiting for each other. A lookup or invalidation that would close a cycle fails with a `GitHubError`. This includes direct recursion and calls through another App using the same store and normalized key. Independent callers can still join the same lookup.

Local invalidation detaches a pending lookup immediately. In the example above, B can invalidate A while A waits for B. A hook still cannot invalidate its own key. Cycle checks also apply during automatic cleanup of child tasks started by a hook or storage adapter. Shared invalidation waits for the store lock, so it participates in cycle detection.

When the last caller cancels, a new caller can start a fresh lookup even if the old hook is still winding down. Existing waiters on an explicitly invalidated lookup can receive its result, but that result cannot overwrite a newer entry.

Bound waits in hooks and adapters, including any external I/O. Use the same Effect runtime for nested calls. A detached runtime loses the caller context, and the SDK cannot see waits through other processes or arbitrary promises. A storage driver must finish cancellation before reporting a timed-out write or deletion.

## Share tokens between Workers

Provide `InstallationTokenStore` when you create the App to reuse tokens across isolates. This example requires a storage driver that honors cancellation and supports absolute expiry in milliseconds. The driver must settle a cancelled write only once it can no longer change storage.

```ts
import { InstallationTokenStore, makeApp } from '@kjanat/effect-octokit/app';
import type { AppCredentials, StoredInstallationToken } from '@kjanat/effect-octokit/app';
import { Effect } from 'effect';

interface Storage {
  get(key: string, signal: AbortSignal): Promise<unknown>;
  put(key: string, value: StoredInstallationToken, expiresAt: number, signal: AbortSignal): Promise<void>;
  delete(key: string, signal: AbortSignal): Promise<boolean>;
}

export function appFactory(storage: Storage) {
  const store = InstallationTokenStore.of({
    get: (key) => Effect.tryPromise(() => storage.get(key, AbortSignal.timeout(2000))),
    put: (key, value) =>
      Effect.tryPromise(() => storage.put(key, value, value.expiresAt, AbortSignal.timeout(2000))),
    delete: (key) => Effect.asVoid(Effect.tryPromise(() => storage.delete(key, AbortSignal.timeout(2000)))),
  });
  return (credentials: AppCredentials) =>
    makeApp(credentials).pipe(Effect.provideService(InstallationTokenStore, store));
}
```

A slow write can finish after expiry. The SDK refuses an expired shared hit and leaves physical deletion to the driver. Use native expiry or periodically delete records whose stored deadline has passed, checking the deadline and deleting atomically to avoid deleting a newer record. A timeout implemented with `Promise.race` alone lets a late write undo invalidation.

The client hashes the API base URL, App ID, installation ID and normalized request into the storage key. For strict entries the key also includes an SDK-owned validation revision. Maintainers increment it when a previously accepted grant could fail the new checks. During a rolling upgrade, each revision reads and invalidates only its own strict records. Stop all writers running the old revision and drain their pending writes before purging that revision’s records. Otherwise an old writer can recreate them. Purging storage does not revoke a token at GitHub. Permissive keys omit this revision.

Only share a store between trusted clients. Records contain a plaintext bearer token and an `expiresAt` timestamp in Unix milliseconds. Restrict access, keep records out of logs and expire them at that timestamp. For Workers KV, serialize each record as JSON and return the decoded object on lookup. Return `null` or `undefined` for a miss.

Each lookup consults the store. Concurrent calls on one App share the pending lookup. The limit of 1,000 local tokens applies only to completed lookups. A storage failure produces a `GitHubError`. For a store-enabled App, invalidation detaches the old lookup before deleting the shared record. Calls arriving during deletion wait behind it and share the next lookup on that App, even when its token is too short-lived to store. Create the factory once per storage owner. Apps using the same store object in one runtime serialize reads, minting, writes and invalidation per installation and normalized request. Different adapters and isolates have separate queues. Route all operations for each key through one Durable Object instance when multiple Workers share tokens. Storage consistency alone cannot order a pending write against deletion.

If you supply a custom `jwt` Effect, also supply its stable `appId` to enable shared storage. An injected `httpClient`, a `beforeRequest` or `afterResponse` hook, or an explicit authorization header makes both strict and permissive tokens local to the App. These Apps never read, write or invalidate shared records. A hook can reject a mint, so a token accepted by another App cannot substitute for one minted under this App’s policy. A custom `fetch` can still use shared storage. If it replaces credentials, provide a separate store for each identity.

### Upgrading an App with a response hook

Older versions could share tokens when only `afterResponse` was configured. After upgrading, invalidating through that App clears only its local token. If you revoke a token or plan to roll back, drain outstanding writes from old workers first. Then invalidate the same scope through a store-enabled App with the same base URL and App ID, or have the storage owner delete the old record. Alternatively, wait for its stored deadline before restarting shared readers.

## Reuse a signing key

Provide a single unencrypted PKCS#1 or PKCS#8 PEM of up to 8,192 characters. RS256 signing requires at least 2,048 bits. Pass an RSA private `CryptoKey` for RS256 directly as `privateKey`, or use `yield* importAppPrivateKey(pem)` from `@kjanat/effect-octokit/app`. The client also imports PEM keys lazily and keeps up to 16 non-extractable signing keys per isolate. The token store never receives the private key.

Installation token adapters must bound their own I/O. Once a write or deletion begins, the shared lock waits for settlement even after interruption. Eventually consistent KV can still return stale data. Across isolates, route the entire lookup, mint, write and invalidation sequence for each key through one strongly consistent owner.
