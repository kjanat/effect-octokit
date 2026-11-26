# Implementation sequence

The request and service contracts underpin named methods and pagination. App traversal reuses those client bindings. Webhook and middleware integration depend on callback lifetimes. The table orders the work by dependency and defines what counts as complete.

| Order | Deliverable                                              | Acceptance criteria                                                                                                                                                         |
| ----- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Cold request, borrowed client and service injection      | Raw/options/defaulted forms retain upstream inference. Custom auth and fetch still run. Interrupt one of two concurrent requests.                                           |
| 2     | All named REST methods and callable helpers              | Catalogue key sets and decorators agree with the chosen distribution. Invalid parameters fail in a type fixture wherever upstream rejects them.                             |
| 3     | REST and GraphQL traversal                               | Two-page signal propagation, consumer early exit, independent runs, normalized metadata, partial GraphQL failure and mapper early stop all pass.                            |
| 4     | Auth, GitHub App and OAuthApp                            | Installation/user/client identity survives nesting; configuration getters, cache scope, URL construction and optional callbacks are tested.                                 |
| 5     | Webhooks, callback runtime and middleware                | Verify original payload before dispatch; preserve aggregate errors and host acknowledgment; demonstrate listener cleanup or documented instance lifetime.                   |
| 6     | Official optional profiles and third-party extension API | Exercise Actions, Enterprise and custom plugin clients. Compare factory exports, hook order, globals touched and runtime import graphs.                                     |
| 7     | Release compatibility report                             | Record exact dependency resolutions, peer range, supported hosts and exceptions. Run [type and behavioral contracts](../../test/README.md) against each advertised profile. |

On an upstream upgrade, regenerate and diff the [inventories](../upstream/README.md). Review added, removed and renamed members, route type drift, deprecations, conditional exports, transport behavior and new callback lifetimes. Identify the module and a test case for each new member. A compatibility exception must identify the upstream version, exposed alternative and specific observable limitation.
