# Sign in a user with OAuth

Use a browser redirect for a website and a device code for a command-line tool. Both flows return a grant with a redacted token. If your automation acts as an installation, use a [GitHub App](apps.md).

## Handle a browser callback

Register the HTTPS callback URL with your OAuth App. Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `GITHUB_REDIRECT_URI`. The callback URL must end in `/oauth/callback` for the default routes. Pass browser requests to the exported function on your server.

```ts
import { makeOAuthApp, makeOAuthWebHandler } from '@kjanat/effect-octokit/oauth';
import { Config, Effect } from 'effect';

const handle = await Effect.runPromise(
  Effect.gen(function* () {
    const app = yield* makeOAuthApp({
      clientId: yield* Config.String('GITHUB_CLIENT_ID'),
      clientSecret: yield* Config.Redacted('GITHUB_CLIENT_SECRET'),
    });
    return makeOAuthWebHandler(app, {
      redirectUri: yield* Config.String('GITHUB_REDIRECT_URI'),
      onSuccess: (grant) =>
        Effect.gen(function* () {
          const github = yield* app.userClient(grant.token);
          const { data } = yield* github.request('GET /user');
          return Response.json({ login: data.login });
        }),
    });
  }),
);

export async function fetch(request: Request) {
  return (await Effect.runPromise(handle(request))) ?? new Response(null, { status: 404 });
}
```

Send users to `GET /oauth/login`. The redirect sets a secure, HTTP-only cookie for ten minutes. Serve both routes on the same host so the browser sends that cookie on the callback. The handler checks the state and exchanges the code with the PKCE verifier before running `onSuccess`. This example returns the login once. Create your application session in `onSuccess` if the user should stay signed in.

If you manage redirects yourself, save the `state` and `verifier` from `app.authorizationUrl({ redirectUri })` in the user’s server-side session. Check the returned state before calling `app.exchangeCode({ code, redirectUri, verifier })`.

## Sign in from a terminal

Enable the device flow for your App and set `GITHUB_CLIENT_ID`. Show the user the verification URL and user code. The client polls until GitHub grants access, the user declines or the challenge expires.

```ts
import { makeGitHub } from '@kjanat/effect-octokit';
import { authenticateDevice } from '@kjanat/effect-octokit/oauth';
import { Config, Console, Effect } from 'effect';

const login = Effect.gen(function* () {
  const grant = yield* authenticateDevice(
    { clientId: yield* Config.String('GITHUB_CLIENT_ID') },
    ({ verification_uri, user_code }) => Console.log(verification_uri, user_code),
  );
  const github = yield* makeGitHub({ auth: grant.token });
  return (yield* github.request('GET /user')).data.login;
});
console.log(await Effect.runPromise(login));
```
