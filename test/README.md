# SDK tests

Run `bun test test` from the repository root. The test suites use local responses to exercise requests, authentication, pagination and event handlers. See the [feature checklist](../docs/compatibility.md) for coverage.

The package check compiles the consumer in `test/consumer` and the [workflow examples](../docs/native-workflows.md) against the packed distribution. [Host checks](host/README.md) cover runtime behavior.
