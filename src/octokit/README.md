# Octokit bindings

These bindings preserve the supplied client’s behavior. Bind each operation to its original receiver and preserve overloads, argument order, return envelopes, synchronous helper properties, callback conventions and plugin decorations. A binding hands a deferred operation to the shared [Effect implementation](../effect/README.md). A pure metadata lookup can return immediately.

| Family                                  | Boundary                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| [Client and request](client/README.md)  | Constructors, defaults, request overloads, endpoint preparation and transport options |
| [Named REST](rest/README.md)            | All namespaces, decorated names and eligible legacy aliases                           |
| [GraphQL](graphql/README.md)            | Generic operations, partial responses and cursor pagination                           |
| [Pagination](pagination/README.md)      | Upstream REST page normalization and SDK collection overloads                         |
| [Authentication](auth/README.md)        | Auth strategies, token acquisition, callbacks and hooks                               |
| [GitHub Apps](apps/README.md)           | App and installation clients, resource iterators and conditional components           |
| [OAuth Apps](oauth/README.md)           | User clients, token lifecycle, device/web flows and notifications                     |
| [Webhooks](webhooks/README.md)          | Signature verification, event dispatch and listener capabilities                      |
| [Host middleware](middleware/README.md) | Request/response conventions for the supported server hosts                           |
| [Plugins and hooks](plugins/README.md)  | SDK composition, request hooks and typed third-party extensions                       |

Never substitute a new default client for one supplied by a caller. Never install a global hook to inject a single operation's signal. Keep scheduling, error tagging, scopes and fiber policy in the adjacent Effect tree.
