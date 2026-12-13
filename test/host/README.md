# Host checks

`smoke.ts` uses a local fetch implementation to check lazy requests, response metadata and the OAuth login redirect. It imports the built package.

`live.ts` checks a running GitHub Enterprise Server and a deployed Lambda OAuth login endpoint. Set `GHES_TOKEN` in the environment and pass both HTTPS URLs.

```sh
bun test/host/live.ts https://github.example.com/api/v3 https://api.example.com/oauth/login
```

The script checks the authenticated user response and the login redirect’s state parameter. It stops before following the redirect.
