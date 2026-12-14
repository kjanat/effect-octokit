# Receive signed webhooks

Set `GITHUB_WEBHOOK_SECRET` to the secret configured for your webhook. This local example signs a sample ping, verifies its signature and prints the message and HTTP status.

Pass the original request body to the handler so it can verify GitHub’s signature. Register listeners in the same scope as the server. Closing that scope removes the listeners.

```ts
import { webhooksHandler } from '@kjanat/effect-octokit/middleware/web';
import { webhookSchema } from '@kjanat/effect-octokit/rest/webhooks';
import { makeWebhooks } from '@kjanat/effect-octokit/webhooks';
import { Config, Console, Effect } from 'effect';

const receive = Effect.gen(function* () {
  const hooks = yield* makeWebhooks({
    secret: yield* Config.Redacted('GITHUB_WEBHOOK_SECRET'),
    schema: webhookSchema,
  });
  yield* hooks.on('issues.opened', (event) => Console.log(event.payload.issue.title));
  yield* hooks.on('ping', (event) => Console.log(event.payload.zen));
  const handle = webhooksHandler(hooks);
  const body = JSON.stringify({ zen: 'Hello from GitHub' });
  const request = new Request('https://example.com/api/github/webhooks', {
    method: 'POST',
    body,
    headers: {
      'content-type': 'application/json',
      'x-github-delivery': 'example',
      'x-github-event': 'ping',
      'x-hub-signature-256': yield* hooks.sign(body),
    },
  });
  return yield* handle(request);
});
const response = await Effect.runPromise(Effect.scoped(receive));
console.log(response?.status);
```

## Connect the handler to a server

For live deliveries, create `hooks`, register listeners and create `handle` once inside the scope that owns the server. Keep that scope open while serving requests. Pass each incoming `Request` directly to `handle` with the signature GitHub supplied. Only the local example generates its own signature.

An `undefined` result lets your router try the next handler. The default path is `/api/github/webhooks` and the default body limit is 25 MiB. Set `path` and `maxBytes` in the second argument to `webhooksHandler` to change them.

The handler waits for listeners by default. To acknowledge a verified delivery while listeners continue, pass `acknowledgeAfter: { duration: '5 seconds', scope }` with a scope that outlives the request. The handler returns HTTP 202 if dispatch is still running at that point. Closing the scope interrupts pending work. Use `nodeHandler` or `lambdaHandler` for a Node server or Lambda function.

## Diagnose a delivery

The handler returns 401 for a missing or invalid signature, 413 for a body above the limit and 500 if a listener fails before acknowledgment. During secret rotation, pass the previous secret in `additionalSecrets` while deliveries signed with it are still in flight.

Passing `webhookSchema` validates the payload and gives each listener the fields for its event. Omit it to receive an unchecked JSON object after signature verification. For installation-specific calls, use the [App client for the event](apps.md).
