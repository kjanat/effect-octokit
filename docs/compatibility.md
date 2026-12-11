# Compatibility report

The checks below use the versions in [bun.lock](../bun.lock). The [upstream profile inventory](upstream/profiles.md) lists the independently versioned SDK packages.

| Dependency | Declared range | Locked version |
| ---------- | -------------- | -------------- |
| Effect     | `^4.1.5`       | `4.1.6`        |
| octokit    | `^5.0.5`       | `5.0.5`        |

The research workspace also locks Core `7.0.8`, REST `22.0.1`, Actions `8.0.4`, Enterprise Cloud `15.2.1`, and Enterprise Server `20.0.0`. The umbrella resolves REST methods `17.0.0` and REST pagination `14.0.0`; the standalone research plugins resolve methods `18.0.0` and pagination `16.0.0`. These are distinct profiles, not interchangeable endpoint catalogues.

The Bun `1.4.5` runtime fixtures use synthetic responses. The [profile tests](../test/profiles/plugins.test.ts) exercise custom extensions, the text-file plugin, Enterprise plugin presence and a GHES 3.16 endpoint, legacy REST and Actions clients, and the umbrella retry helper. The [transport probes](upstream/observations.md) cover specific upstream iterator and cancellation behavior.

The [packed consumer check](../tools/check-package.ts) loads the JavaScript entry points and the package manifest under Node 26.13.1. TypeScript 7.0.2 checks their declarations with NodeNext resolution, `skipLibCheck: false` and `@types/node` selected. The consumer declares only Effect and the adapter. It exercises PR checks, token auth, GitHub App and OAuth clients, webhooks, device flow and an Enterprise profile. Octokit is an adapter dependency.

The adapter installs Webhooks 14.4.0 for its standalone factory. Octokit App 16.1.5 allows Webhooks 14.3.0 and may resolve it separately. The App facade uses the common dispatcher API and exposes `raw.verifyAndParse` as optional; check for it before calling. A separate packed-consumer check uses a fresh npm install with both versions and verifies the types and behavior under Node.

CI runs the built browser bundle in a Chromium page and a dedicated Worker, then in Deno and a Deno Worker, using synthetic REST and OAuth responses. The Lambda tests cover API Gateway v2 request bodies and cookies. The [live smoke runner](../test/host/README.md) can check a deployed OAuth login route and an authenticated GHES request when the owner supplies endpoints. Actual AWS Lambda and GitHub Enterprise deployments remain unverified.

An App iterator can keep waiting on an SDK request after its consuming fiber exits. The adapter requests iterator cleanup and lets that pending SDK call finish. Custom plugins can cancel their own I/O through the signal passed to `use`.

REST namespace reads and read-only legacy aliases follow the current SDK properties, including method replacements. A wrapper saved before replacement still calls the method it originally wrapped. Named Enterprise profiles require the endpoint helpers exposed by the REST facade. REST pagination can emit an empty page without a URL or list metadata when Octokit handles HTTP 409. This shape also reaches pagination mappers.

In Webhooks `14.2.0`, named and wildcard handler promises are awaited and failures aggregated. The SDK invokes `onError` callbacks without awaiting their promises and logs failures from those callbacks; dispatch completion therefore does not establish completion of an asynchronous error handler.

The `@octokit/plugin-create-or-update-text-file` `6.0.3` helper does not expose a signal for its internal requests. Interrupting its wrapper cannot propagate cancellation into those requests.

The Webhooks Node middleware can acknowledge a timed-out request with HTTP 202 while processing continues. OAuth Node middleware does not bind a disconnect signal, and a matching request whose body stream errors receives a 400 response. The middleware entry points preserve these SDK behaviors.
