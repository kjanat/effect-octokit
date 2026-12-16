# Handle a failed request

A 404 response can mean a repository is missing or private. This program returns `null` in either case and propagates other failures.

```ts
import { GitHub, safeDiagnostic } from '@kjanat/effect-octokit';
import { boundedErrorBody } from '@kjanat/effect-octokit/transport';
import { Console, Effect } from 'effect';

const layer = GitHub.layer({
  decodeErrorBody: boundedErrorBody({ maxBytes: 8192, timeout: '2 seconds' }),
});

const lookup = Effect.gen(function* () {
  const github = yield* GitHub;
  return yield* github
    .request('GET /repos/{owner}/{repo}', {
      owner: 'Effect-TS',
      repo: 'effect',
    })
    .pipe(
      Effect.map(({ data }) => data.full_name),
      Effect.catchIf(
        (error) => error.status === 404,
        () => Effect.succeed(null),
      ),
      Effect.tapError((error) => Console.error(safeDiagnostic(error))),
    );
});
console.log(await Effect.runPromise(lookup.pipe(Effect.provide(layer))));
```

## Diagnose the failure

`safeDiagnostic(error)` returns `_tag`, `status` and `requestId`. For [strict installation grants](apps.md#validate-a-scoped-grant), it also returns the safe failure `reason`. The ID comes from GitHub’s `x-github-request-id` response header. A transport failure can leave both the status and the ID undefined. Keep the full error inside your program because `data`, `headers` and `cause` can contain private information.

## Limit error bodies

The example uses `boundedErrorBody` to read up to 8 KiB of a failed response within two seconds. Successful downloads are unaffected.

The decoder parses JSON when the stream ends before the limit. At the exact limit it returns text, since waiting for another chunk to confirm completion could stall the request. A zero limit, timeout or read failure leaves it undefined. Status and headers remain available. A 403 without rate limit headers can only be recognized as throttling if the retained message contains the relevant phrase.

## Limit retries

The default client makes one attempt. Use `GitHub.layer({ retries: 2 })` for up to three attempts per eligible GET or HEAD request, including each page of a REST stream. The client retries transport failures, server errors, 429 responses and 403 responses that indicate throttling. It uses a numeric `retry-after` delay or the rate limit reset time when available, then falls back to exponential backoff.

Writes, GraphQL POST requests and `bodyStream` downloads bypass automatic retries. If a write loses its response, check the remote state before repeating it. To space out request starts across one client, set `minRequestInterval`, for example `GitHub.layer({ minRequestInterval: '1 second' })`.

## Decide when to retry a read

Read `error.kind`, `error.isRetryable` and `error.retryAfterMs` when you control the retry loop. The delay uses milliseconds and describes the first retry. A terminal failure has no retry delay.

| Kind                 | How the client recognizes it                                                                     | Delay                                                                                                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PrimaryRateLimit`   | HTTP 403 or 429 with `x-ratelimit-remaining: 0`                                                  | Wait until `x-ratelimit-reset` (Unix seconds) or the end of `retry-after`, whichever is later. Ignore elapsed resets. If neither header provides a usable delay, wait one minute. |
| `SecondaryRateLimit` | Other 429 responses, or a 403 with `retry-after` or a secondary limit or abuse detection message | Use `retry-after` in seconds if valid. Otherwise wait at least one minute.                                                                                                        |
| `PermissionDenied`   | Other 403 responses                                                                              | Check the credential and its permissions before trying again.                                                                                                                     |
| `Transport`          | The HTTP exchange failed                                                                         | Wait one second.                                                                                                                                                                  |
| `Http`               | Other HTTP responses                                                                             | Server errors use `retry-after` or one second. A 401, 404 or 422 ends the retry loop.                                                                                             |
| `Other`              | Local failures such as an invalid base URL                                                       | Correct the input.                                                                                                                                                                |

`isRetryable` describes the failure. A write can still have taken effect on GitHub. For repeated [rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#exceeding-the-rate-limit), limit attempts and increase the fallback delay exponentially.

## Save a failure in a workflow

`error.toWorkflowFailure()` returns a plain object with the diagnostic fields plus `kind`, `isRetryable` and `retryAfterMs`. Pass the one-based attempt number to `error.toWorkflowFailure(attempt)` to double the fallback for each retry. Invalid attempt numbers (nonpositive, fractional, unsafe or non-finite) use attempt one. Exponential fallback stops at 2,147,483,647 ms. Explicit server delays retain their full duration in both the client and workflow projection. Effect splits long sleeps automatically. If you use JavaScript timers directly, sleep in chunks of at most 2,147,483,647 ms until the full interval has elapsed. You can pass the result to `structuredClone` even if the original error contains a function or a symbol. Use the [Worker example](workers.md) to stop terminal failures with `NonRetryableError` and schedule the next read with `step.sleep()`.

[Make a request](start.md) · [Read multiple pages](pagination.md)

Each buffered attempt and stream owns its injected fetch until completion or interruption. Scope closure and caller abort reject the request even if the transport ignores cancellation. A scoped fetch deadline includes headers and body. Late bodies are cancelled on arrival. The wrapper releases its reader immediately and leaves asynchronous cancellation to the underlying transport. URL, response type, redirect state and the original headers are exposed on the wrapper. Treat response hooks as observers. Reading a body in a hook can consume its diagnostics.

Manual redirects with a Location return an HTTP error from headers alone after `afterResponse` finishes. The hook runs first. Reading the body inside it can block indefinitely on a stalled redirect, so inspect only status and headers for redirects. Browsers can hide cross-origin redirect details behind an opaque response. A custom transport that follows redirects internally must enforce its own redirect policy.
