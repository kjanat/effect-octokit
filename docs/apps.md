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

Pass a `StrictInstallationTokenRequest` with `verification: 'strict'` as the second argument. Select a nonempty repository set by IDs, names or pinned ID and full-name pairs. Pinned requests send the IDs to GitHub and check the returned ID-to-name pairing. Repository names are case-insensitive.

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
  permissions: { actions: 'write' },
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

For ID-only checks, use `repositories: { by: 'id', ids: [123456] }`. For name checks, use `repositories: { by: 'name', names: ['registry'] }`. Supply a permissions object with the exact access levels you expect. GitHub’s implicit `metadata: read` is allowed. Invalid requests fail locally with `InvalidScope`. A rejected response error identifies the repository or permission issue before either cache accepts the token. Clients and layers acquire the token when a request needs it.

Equivalent strict requests reuse the same cache entry and can invalidate it. Each verification policy has its own entries in both caches. A plain scope continues to request restricted access with token and expiry checks. When you omit the scope, GitHub supplies the installation’s default access.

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

The client hashes the API base URL, App ID, installation ID and normalized request into the storage key. Only share a store between trusted clients. Records contain a plaintext bearer token and an `expiresAt` timestamp in Unix milliseconds. Restrict access, keep records out of logs and expire them at that timestamp. For Workers KV, serialize each record as JSON and return the decoded object on lookup. Return `null` or `undefined` for a miss.

Each lookup consults the store. Concurrent calls on one App share the pending lookup. A storage failure produces a `GitHubError`. Invalidation deletes the shared record. Create the factory once per storage owner. Apps using the same store object in one runtime serialize reads, minting, writes and invalidation per installation and normalized request. Different adapters and isolates have separate queues. Route all operations for each key through one Durable Object instance when multiple Workers share tokens. Storage consistency alone cannot order a pending write against deletion.

If you supply a custom `jwt` Effect, also supply its stable `appId` to enable shared storage. Clients with an injected `httpClient`, a `beforeRequest` hook or an explicit authorization header keep tokens local. A custom `fetch` can still use shared storage. If it replaces credentials, provide a separate store for each identity.

## Reuse a signing key

Provide a single unencrypted PKCS#1 or PKCS#8 PEM of up to 8,192 characters. RS256 signing requires at least 2,048 bits. Pass an RSA private `CryptoKey` for RS256 directly as `privateKey`, or use `yield* importAppPrivateKey(pem)` from `@kjanat/effect-octokit/app`. The client also imports PEM keys lazily and keeps up to 16 non-extractable signing keys per isolate. The token store never receives the private key.

Installation token adapters must bound their own I/O. Once a write or deletion begins, the shared lock waits for settlement even after interruption. Eventually consistent KV can still return stale data. Across isolates, route the entire lookup, mint, write and invalidation sequence for each key through one strongly consistent owner.
