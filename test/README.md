# Compatibility and acceptance

Use the public entry points. The oracle is the same configured Octokit version, given the same inputs and a recording fake fetch. Run side-by-side with independent clients so state or exhausted request bodies cannot leak across comparisons. Use real SDK hooks, pagination and auth strategies where their behavior is under test. Fixture payloads and credentials should be synthetic.

| Suite | Responsibility |
| --- | --- |
| [Type contracts](types/README.md) | Endpoint, capability, environment, error, callback and stream inference |
| [Runtime parity](runtime/README.md) | Match real SDK requests, results, failures, event dispatch, middleware and lifetimes |
| [Distribution matrix](profiles/README.md) | Compare package exports, supported hosts, optional dependencies and drift |

These directories specify future tests. No test runner, credentials, workflows or executable fixtures are needed for this research scaffold.
