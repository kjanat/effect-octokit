import { createWebWorkerHandler as createOAuthWebWorkerHandler } from '@octokit/oauth-app';
import { createWebMiddleware as createWebhooksWebMiddleware } from '@octokit/webhooks';
import type { HostFactory } from './invoke.ts';
import { bindHost } from './invoke.ts';

export { handleRequest, unknownRouteResponse } from '@octokit/oauth-app';
export { invoke } from './invoke.ts';
export { createOAuthWebWorkerHandler, createWebhooksWebMiddleware };

export const makeOAuthWebHandler: HostFactory<typeof createOAuthWebWorkerHandler> =
	bindHost(createOAuthWebWorkerHandler);
export const makeWebhooksWebHandler: HostFactory<typeof createWebhooksWebMiddleware> =
	bindHost(createWebhooksWebMiddleware);
