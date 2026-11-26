# Upstream API inventory

Research snapshot, 26 November 2026. The baseline is the published npm artifact `octokit@5.0.5` and its resolved dependencies, with `effect@4.1.5` for the interruption probe. The [research tools](../../tools/README.md) index the locked npm packages, regenerate the catalogues and check for drift. A different lockfile or plugin profile can expose different methods. The libraries are JavaScript runtime packages with TypeScript declarations.

| Surface                                                                      | Reference                                               |
| ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| Umbrella, Core, REST, Actions and plugin-built clients                       | [Distribution profiles and public exports](profiles.md) |
| Generated named methods, defaults, decorations and additional literal routes | [REST catalogue](rest/README.md)                        |
| Enterprise Cloud and versioned GHES/admin plugin methods                     | [Enterprise catalogue](enterprise/README.md)            |
| Event names and action discriminants                                         | [Webhook catalogue](webhook-events.md)                  |
| Observations from source inspection and mock-transport runs                  | [Behavior and reproduction](observations.md)            |
| Mapping from SDK member to Effect value                                      | [Bindings](../../src/octokit/README.md)                 |
| Each inventoried runtime export and its adapter status                       | [Export mapping](export-mapping.md)                     |

**Coverage boundary.** Target the JavaScript umbrella, its constituent client/App/OAuth/webhooks APIs, and documented optional public modules listed here. Use raw requests for routes outside the catalogue. Access plugin-specific members through a typed extension adapter or the concrete client callback. Add a catalogue entry when exposing a new named member. Internal private fields, SDKs for other languages, GitHub Actions workflow executables and experimental independent clients such as `octokit-next.js` are separate products.

**Evidence order.** Inspect package exports, published declarations, shipped runtime and then the upstream README. Compare observed behavior with its promises. Use generated operation data for route membership; generated OpenAPI alone cannot establish renamed methods, receiver behavior, plugin composition or cancellation. [Umbrella release source](https://github.com/octokit/octokit.js/tree/45c56ffaa6d1799dd4ebaf83f06a8fc64fc39c49) · [Published package](https://unpkg.com/octokit@5.0.5/package.json)
