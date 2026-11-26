# Distribution and runtime compatibility

Test the umbrella, bare Core, REST, Actions, a plugin subclass and optional Enterprise clients independently. Record independent resolutions of endpoint and request declarations. Exercise both direct imports and downstream compiled consumers. The official SDK's general browser support does not imply server middleware or every auth strategy is portable.

| Host                      | Boundary to verify                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Node                      | Package engine range, ESM exports, injected/default fetch, stream upload, webhook verification, App/OAuth Node middleware, Actions proxy behavior.                                         |
| Browsers and Web Workers  | Browser-safe root import, Web Crypto/fetch/AbortSignal behavior, OAuth flow eligibility and Web middleware. Never bundle Node-only middleware or app secrets through a shared entry point. |
| Bun and Deno              | Test package resolution, fetch and Web Streams on each runtime before listing support. Avoid claiming full Node API parity from a successful root import.                                  |
| AWS Lambda API Gateway v2 | Verify the exact OAuth event/result handler and encoding contracts. Test the host adapter independently of the portable client.                                                            |
| GHES and Enterprise Cloud | Retain host, API prefixes, upload URL, API version and plugin-specific route set. Exercise endpoint discovery without requiring an enterprise instance.                                    |

Record supported, unsupported and unverified combinations by entry point and package version. Keep private module resolution in research tooling only. Verify side-effect-free root imports, optional dependencies absent, duplicate copies of SDK error classes, and that the library and caller use the same Effect peer major.
