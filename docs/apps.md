# Read repositories as a GitHub App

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
