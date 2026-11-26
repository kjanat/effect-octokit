# Handwritten Effect behavior

These modules define how callers use the library. Keep them independent of GitHub endpoint counts and namespaces. Each receives operations already bound to the correct SDK instance. Every generated method must go through these same contracts.

| Module                                   | Responsibility                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| [Service](service/README.md)             | Dependency injection, capability typing, lifetime, test substitution    |
| [Execution](execution/README.md)         | Deferred work, signal composition, interruption and finalization        |
| [Errors](errors/README.md)               | Stable tagged failures, original causes and safe diagnostic projections |
| [Streams](streams/README.md)             | Page demand, cleanup and partial consumption                            |
| [Callbacks](callbacks/README.md)         | Effect handlers called by foreign runtimes and scoped subscription      |
| [Policy and telemetry](policy/README.md) | Retry configuration, rate-limit information and trace boundaries        |

When an upstream API has no cancellation or unsubscribe parameter, record the real guarantee on that operation. Generic promise lifting cannot add either capability. Keep hidden background fibers, global runtime creation, eager network access and automatic write retries out of this tree.
