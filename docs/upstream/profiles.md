# Client profiles and package exports

| Client | Capabilities at the recorded baseline |
| --- | --- |
| `octokit@5.0.5` | Core plus namespaced REST, REST and GraphQL pagination, retry and throttling. Exports App and OAuthApp configured with its Octokit constructor, RequestError and App Node middleware. Exports PageInfoForward and PageInfoBackward as types. |
| `@octokit/core@7.0.8` | request, graphql, auth, log, hook, static defaults/plugin/plugins/VERSION. Standard members such as REST and pagination are conditional on plugins. |
| `@octokit/rest@22.0.1` | Core plus legacy top-level and namespaced REST, REST pagination and request logging. Does not install the umbrella’s retry/throttle or GraphQL pagination by default. |
| `@octokit/action@8.0.4` | Actions specialization with proxy support, environment auth, REST aliases and REST pagination. |
| App, OAuthApp and Webhooks | Separate objects with their own constructors, options, methods, callbacks, and middleware. Preserve optional components on borrowed instances. |
| Enterprise and custom clients | Respect exactly the requested client constructor. Enterprise plugins have their own versioned operations, some with older URL-template syntax. Arbitrary plugins retain their concrete types through the extension API. |

### Package-level surface

These are the named runtime values in the examined release sources, plus the type-only packages. Re-export or delegate pure metadata, type declarations and factories as appropriate. Give I/O methods the corresponding Effect or Stream semantics. Some packages expose additional type-only subpaths. Preserve public input/result aliases for the relevant operations, including RestEndpointMethodTypes, Endpoints, PaginatingEndpoints, GraphQL page info, the auth strategy unions, webhook event/payload and App callback types. Type-only exports do not require runtime wrappers.

| Package and release | Runtime values |
| --- | --- |
| [@octokit/action 8.0.4](https://unpkg.com/@octokit/action@8.0.4/package.json) | `Octokit`, `customFetch`, `getProxyAgent` |
| [@octokit/app 16.1.4](https://unpkg.com/@octokit/app@16.1.4/package.json) | `App`, `createNodeMiddleware` |
| [@octokit/auth-action 6.0.3](https://unpkg.com/@octokit/auth-action@6.0.3/package.json) | `createActionAuth` |
| [@octokit/auth-app 8.3.1](https://unpkg.com/@octokit/auth-app@8.3.1/package.json) | `createAppAuth`, `createOAuthUserAuth` |
| [@octokit/auth-callback 6.0.0](https://unpkg.com/@octokit/auth-callback@6.0.0/package.json) | `createCallbackAuth` |
| [@octokit/auth-oauth-app 9.0.5](https://unpkg.com/@octokit/auth-oauth-app@9.0.5/package.json) | `createOAuthAppAuth`, `createOAuthUserAuth` |
| [@octokit/auth-oauth-device 8.0.5](https://unpkg.com/@octokit/auth-oauth-device@8.0.5/package.json) | `createOAuthDeviceAuth` |
| [@octokit/auth-oauth-user 6.0.4](https://unpkg.com/@octokit/auth-oauth-user@6.0.4/package.json) | `createOAuthUserAuth`, `requiresBasicAuth` |
| [@octokit/auth-token 6.0.0](https://unpkg.com/@octokit/auth-token@6.0.0/package.json) | `createTokenAuth` |
| [@octokit/auth-unauthenticated 7.0.5](https://unpkg.com/@octokit/auth-unauthenticated@7.0.5/package.json) | `createUnauthenticatedAuth` |
| [@octokit/core 7.0.8](https://unpkg.com/@octokit/core@7.0.8/package.json) | `Octokit` |
| [@octokit/endpoint 11.0.6](https://unpkg.com/@octokit/endpoint@11.0.6/package.json) | `endpoint` |
| [@octokit/graphql 9.0.5](https://unpkg.com/@octokit/graphql@9.0.5/package.json) | `GraphqlResponseError`, `graphql`, `withCustomRequest` |
| [@octokit/oauth-app 8.0.4](https://unpkg.com/@octokit/oauth-app@8.0.4/package.json) | `OAuthApp`, `createAWSLambdaAPIGatewayV2Handler`, `createNodeMiddleware`, `createWebWorkerHandler`, `handleRequest`, `sendNodeResponse`, `unknownRouteResponse` |
| [@octokit/oauth-authorization-url 8.0.0](https://unpkg.com/@octokit/oauth-authorization-url@8.0.0/package.json) | `oauthAuthorizationUrl` |
| [@octokit/oauth-methods 6.0.5](https://unpkg.com/@octokit/oauth-methods@6.0.5/package.json) | `VERSION`, `checkToken`, `createDeviceCode`, `deleteAuthorization`, `deleteToken`, `exchangeDeviceCode`, `exchangeWebFlowCode`, `getWebFlowAuthorizationUrl`, `refreshToken`, `resetToken`, `scopeToken` |
| [@octokit/openapi-types 29.0.1](https://unpkg.com/@octokit/openapi-types@29.0.1/package.json) | Type declarations |
| [@octokit/openapi-webhooks-types 12.1.0](https://unpkg.com/@octokit/openapi-webhooks-types@12.1.0/package.json) | Type declarations |
| [@octokit/plugin-create-or-update-text-file 6.0.3](https://unpkg.com/@octokit/plugin-create-or-update-text-file@6.0.3/package.json) | `composeCreateOrUpdateTextFile`, `createOrUpdateTextFile` |
| [@octokit/plugin-enterprise-cloud 15.2.1](https://unpkg.com/@octokit/plugin-enterprise-cloud@15.2.1/package.json) | `enterpriseCloud` |
| [@octokit/plugin-enterprise-compatibility 6.0.3](https://unpkg.com/@octokit/plugin-enterprise-compatibility@6.0.3/package.json) | `enterpriseCompatibility` |
| [@octokit/plugin-enterprise-server 20.0.0](https://unpkg.com/@octokit/plugin-enterprise-server@20.0.0/package.json) | `enterpriseServer313`, `enterpriseServer313Admin`, `enterpriseServer314`, `enterpriseServer314Admin`, `enterpriseServer315`, `enterpriseServer315Admin`, `enterpriseServer316`, `enterpriseServer316Admin` |
| [@octokit/plugin-paginate-graphql 6.0.0](https://unpkg.com/@octokit/plugin-paginate-graphql@6.0.0/package.json) | `VERSION`, `paginateGraphQL` |
| [@octokit/plugin-paginate-rest 14.0.0](https://unpkg.com/@octokit/plugin-paginate-rest@14.0.0/package.json) | `composePaginateRest`, `isPaginatingEndpoint`, `paginateRest`, `paginatingEndpoints` |
| [@octokit/plugin-request-log 6.0.0](https://unpkg.com/@octokit/plugin-request-log@6.0.0/package.json) | `requestLog` |
| [@octokit/plugin-rest-endpoint-methods 17.0.0](https://unpkg.com/@octokit/plugin-rest-endpoint-methods@17.0.0/package.json) | `legacyRestEndpointMethods`, `restEndpointMethods` |
| [@octokit/plugin-retry 8.1.1](https://unpkg.com/@octokit/plugin-retry@8.1.1/package.json) | `VERSION`, `retry` |
| [@octokit/plugin-throttling 11.0.5](https://unpkg.com/@octokit/plugin-throttling@11.0.5/package.json) | `throttling` |
| [@octokit/request 10.0.16](https://unpkg.com/@octokit/request@10.0.16/package.json) | `request` |
| [@octokit/request-error 7.1.2](https://unpkg.com/@octokit/request-error@7.1.2/package.json) | `RequestError` |
| [@octokit/rest 22.0.1](https://unpkg.com/@octokit/rest@22.0.1/package.json) | `Octokit` |
| [@octokit/types 18.0.0](https://unpkg.com/@octokit/types@18.0.0/package.json) | Type declarations |
| [@octokit/webhooks 14.2.0](https://unpkg.com/@octokit/webhooks@14.2.0/package.json) | `Webhooks`, `createEventHandler`, `createNodeMiddleware`, `createWebMiddleware`, `emitterEventNames`, `validateEventName` |
| [@octokit/webhooks-methods 6.0.0](https://unpkg.com/@octokit/webhooks-methods@6.0.0/package.json) | `sign`, `verify`, `verifyWithFallback` |
| [octokit 5.0.5](https://unpkg.com/octokit@5.0.5/package.json) | `App`, `OAuthApp`, `Octokit`, `RequestError`, `createNodeMiddleware` |

The recorded versions describe the inspected dependency graph and optional packages. In particular, @octokit/types resolves to different majors inside different packages. Platform-conditional implementations and type-only exports should be rechecked against the published export map when packaging. The broader Octokit organization also publishes schemas, fixtures, applications and non-JavaScript SDKs outside this adapter’s client surface.

[Route differences](rest/routes.md) · [Enterprise profiles](enterprise/README.md) · [Plugin contracts](../../src/octokit/plugins/README.md)
