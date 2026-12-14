# Host checks

`smoke.ts` uses a local fetch implementation to check lazy requests, response metadata and the OAuth login redirect. It imports the built package.

`live.ts` checks a running GitHub Enterprise Server and a deployed Lambda OAuth login endpoint. Set `GHES_TOKEN` in the environment and pass both HTTPS URLs.

```sh
bun test/host/live.ts https://github.example.com/api/v3 https://api.example.com/oauth/login
```

The script checks the authenticated user response and the login redirect’s state parameter. It stops before following the redirect.

## Cloudflare Workers

Run the optional offline test with Bun and `workerd` installed. From the repository root, build the SDK and bundle the test for the Workers runtime.

```sh
bun run build
bun build test/host/workerd.ts --target=browser --outfile=test/host/dist/worker.mjs
workerd test test/host/workerd.capnp
bun test/host/overlap.ts
```

The test generates an ephemeral RSA key, signs a GitHub App JWT and verifies an Actions OIDC token against a local key set. It also checks the repository schema, ETag revalidation and a structured clone of a rate limit failure. All HTTP responses come from local fixtures. The Worker runs without `nodejs_compat` or a Cloudflare account.

The overlap check starts a local HTTP key endpoint and sends two requests to workerd. It disconnects the first while both are waiting for keys and checks that the second finishes with a single shared key fetch. It repeats this after key expiry using the Effect test clock.
