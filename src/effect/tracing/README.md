# Opt-in request tracing

`traceRequest` creates a logical operation span and a child span for each fetch invoked by Octokit, including retries. It is opt-in for each operation. Pass the provided request options to the operation:

```ts
const result = traceRequest(github, 'request', (request) =>
	github.request('GET /repos/{owner}/{repo}', { owner, repo, request }),
);
```

The family is one of `request`, `rest`, or `graphql`. An optional fourth argument supplies per-call request options, including a custom fetch and caller signal. A per-call fetch takes precedence over the client's configured fetch, followed by the global fetch. Existing request hooks and retry settings remain in control. Only operations that receive the provided request options are observed; SDK work that ignores those options cannot expose its attempts here.

The operation span records the family, outcome, and attempt count, including when the waiting fiber is interrupted. Attempt spans record the attempt number, HTTP status when available, and outcome; a rejected fetch whose signal was aborted is recorded as aborted. Span names and attributes do not include URLs, route parameters, tokens, headers, response bodies, or error messages. The original result or failure is returned to the caller separately. Interruption stops waiting for the operation; a custom transport that ignores its signal may continue in the background.
