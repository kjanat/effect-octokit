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

The cache expires tokens one minute before GitHub’s expiry time. After revocation, run `app.invalidateInstallationToken(id, scope)` with the same scope so the next request fetches a fresh token.

## Validate a scoped grant

Pass a grant policy as the third argument to `installationToken`, `installation` or `installationLayer` to validate GitHub’s response before using or caching the token. Strict requests need at least one repository ID or name and an explicit permissions object.

```ts
import type { GitHubApp } from '@kjanat/effect-octokit/app';

export function admissionToken(app: GitHubApp, installationId: number) {
  return app.installationToken(
    installationId,
    { repository_ids: [123456], permissions: { actions: 'write' } },
    { expectedRepositories: [{ id: 123456, fullName: 'example/registry' }] },
  );
}
```

Pass `{}` as the policy to verify the exact requested repository IDs or repository names and permission levels. Name matching is case-insensitive. Set `expectedRepositories` to also pin each numeric ID to its full `owner/repo` name. GitHub’s implicit `metadata: read` is allowed. A rejected grant yields an `InstallationTokenGrantError` with a `reason` and leaves both caches free of that token. Installation clients perform this check when they first need a token.

Each strict policy has its own entries in both caches. Invalidate them with `app.invalidateInstallationToken(id, scope, policy)`. When you omit the policy, the client uses the existing token and expiry checks. When you omit both scope and policy, GitHub supplies the installation’s default access.

## Share tokens between Workers

Provide `InstallationTokenStore` when you create the App to reuse tokens across isolates. The following adapter accepts a Durable Object storage binding with `get`, `put` and `delete` methods.

```ts
import { InstallationTokenStore, makeApp } from '@kjanat/effect-octokit/app';
import type { AppCredentials, StoredInstallationToken } from '@kjanat/effect-octokit/app';
import { Effect } from 'effect';

interface Storage {
  get(key: string): Promise<unknown>;
  put(key: string, value: StoredInstallationToken): Promise<void>;
  delete(key: string): Promise<boolean>;
}

export function appFactory(storage: Storage) {
  const store = InstallationTokenStore.of({
    get: (key) => Effect.tryPromise(() => storage.get(key)),
    put: (key, value) => Effect.tryPromise(() => storage.put(key, value)),
    delete: (key) => Effect.asVoid(Effect.tryPromise(() => storage.delete(key))),
  });
  return (credentials: AppCredentials) =>
    makeApp(credentials).pipe(Effect.provideService(InstallationTokenStore, store));
}
```

The client hashes the API base URL, App ID, installation ID, sorted scope and any grant policy into the storage key. Only share a store between trusted clients. Records contain a plaintext bearer token and an `expiresAt` timestamp in Unix milliseconds. Restrict access, keep records out of logs and expire them at that timestamp. For Workers KV, serialize each record as JSON and return the decoded object on lookup. Return `null` or `undefined` for a miss.

Each lookup consults the store. Concurrent calls on one App share the pending lookup. A storage failure produces a `GitHubError`. Invalidation deletes the shared record. Create the factory once per storage owner. Apps using the same store object in one runtime serialize reads, minting, writes and invalidation per installation, scope and grant policy. Different adapters and isolates have separate queues. Route all operations for each key through one Durable Object instance when multiple Workers share tokens. Storage consistency alone cannot order a pending write against deletion.

If you supply a custom `jwt` Effect, also supply its stable `appId` to enable shared storage. Clients with an injected `httpClient`, a `beforeRequest` hook or an explicit authorization header keep tokens local. A custom `fetch` can still use shared storage. If it replaces credentials, provide a separate store for each identity.

## Reuse a signing key

Provide a single unencrypted PKCS#1 or PKCS#8 PEM of up to 8,192 characters. RS256 signing requires at least 2,048 bits. Pass an RSA private `CryptoKey` for RS256 directly as `privateKey`, or use `yield* importAppPrivateKey(pem)` from `@kjanat/effect-octokit/app`. The client also imports PEM keys lazily and keeps up to 16 non-extractable signing keys per isolate. The token store never receives the private key.

Installation token adapters must bound their own I/O. Once a write or deletion begins, the shared lock waits for settlement even after interruption. Eventually consistent KV can still return stale data. Across isolates, route the entire lookup, mint, write and invalidation sequence for each key through one strongly consistent owner.
