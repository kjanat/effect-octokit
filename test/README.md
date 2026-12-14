# SDK tests

Run `bun test test` from the repository root. The test suites use local responses to exercise requests, authentication, pagination and event handlers. Run `bun run research:check` to check Markdown links and execute the request, pagination and failure examples against local fixtures.

The [package check](../CONTRIBUTING.md#local-release-check) compiles the consumer in `test/consumer` and the README and guide examples against the packed distribution. [Host checks](host/README.md) cover runtime behavior.
