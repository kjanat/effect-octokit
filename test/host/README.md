# Host smoke checks

Run `bun run build && bun run test/host/browser.mjs` with Chromium or Chrome and Deno installed. The script bundles the built package for browsers, serves it on loopback, and verifies a synthetic Octokit request and the Web OAuth middleware in both a real browser page and a dedicated Web Worker. It repeats the same bundle in Deno and a Deno Worker. Set `CHROME_BIN` to select a browser executable. All requests use in-memory responses; the temporary server serves only the test bundle and receives its result.

`bun test test/middleware/hosts.test.ts test/runtime/ghes.test.ts` checks API Gateway v2 event translation and a GitHub Enterprise Server API base URL using synthetic requests. The Lambda adapter decodes base64 bodies and combines the v2 cookies with the cookie header before invoking upstream. These checks do not establish compatibility with a deployed Lambda, an API Gateway, or a live GHES installation.

A live Lambda check needs an existing deployment and gateway endpoint; a live GHES check needs an accessible instance and appropriate authentication. Neither is provisioned or accessed by CI. With owner-supplied resources, set `GHES_TOKEN` securely in the environment, then run:

```sh
bun test/host/live.mjs https://github.example.com/api/v3 https://lambda.example.com/api/github/oauth/login
```

The check expects a 200 from GHES `GET /user` and a 302 OAuth login redirect containing its test state. It rejects GHES redirects and sends the token only to the supplied GHES origin. It does not follow the Lambda redirect or send the GHES token to Lambda.
