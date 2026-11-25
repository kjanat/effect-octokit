# Development-time inventory tools

Future tools live here to inventory published packages, compare release surfaces and produce thin named bindings. They run only during development. The published adapter must never fetch OpenAPI or load an internal package path to discover what a request does.

Resolve the public package export map and declarations from the exact consuming package. Record npm version and artifact identity for each profile; follow nested dependencies rather than assuming a hoisted type package is universal. Read shipped named endpoint tables, decorators, eligible pagination routes, enterprise profiles and webhook names. Supplement those with a curated inventory of overloaded callables, synchronous fields, subscriptions, constructors and middleware. Review type/runtime discrepancies manually.

Generate stable, sorted signatures and catalogue rows. Preserve aliases, body remapping, alternate base URLs, empty argument lists and callable helper surfaces. Emit forwarding to real methods only; generated code never contains retry logic, URL expansion, auth, response parsing or Effect runtime policy. Feed the manifest to the [parity checks](../test/README.md). Fail on an unclassified export or a difference requiring human review.

A published package's internal table is acceptable as a version-pinned research input. Prefer a supported export when available. Record the upstream license and provenance before redistributing generated SDK material. The present directory contains the tool contract only.
