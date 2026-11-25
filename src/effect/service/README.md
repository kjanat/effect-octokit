# Services, layers and client ownership

Offer an ordinary service for the standard Octokit facade, a generic `fromOctokit(client)` value constructor, and a layer from an existing client. A plugin-rich instance retains its concrete type in the value facade. A single fixed service identifier cannot preserve a different generic per injection: provide a caller-defined typed service key/layer factory for applications that need plugins through the environment. A bare Core service must not advertise `.rest` or pagination.

A borrowed client keeps its auth cache, hooks, transport, logger and base URL. An owned layer constructs once per layer acquisition, attaches owned resources and releases only those resources. Layer memoization is scoped to the application's composition. Avoid process-wide singletons and cross-installation service lookup. Read configuration/redacted secrets at acquisition only when asked to construct a client.

```ts
const client = fromOctokit(installationOctokit)
const pr = client.rest.pulls.get({ owner, repo, pull_number })
```

Provide narrow capability interfaces for application tests so a consumer can fake its one dependency without fabricating an entire Octokit class. Preserve ordinary Effect environment inference and avoid nested `runPromise` or a hidden runtime. Use a single supported Effect major per release line; the research baseline is Effect 4.1.5. [Effect services](https://github.com/Effect-TS/effect/blob/main/migration/services.md)
