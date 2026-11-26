export {
	createWebWorkerHandler as createOAuthWebWorkerHandler,
	handleRequest,
	unknownRouteResponse,
} from '@octokit/oauth-app';
export { createWebMiddleware as createWebhooksWebMiddleware } from '@octokit/webhooks';
export { invoke } from './invoke.ts';

import { createWebWorkerHandler as createOAuthWebHandlerSDK } from '@octokit/oauth-app';
import type { HostFactory } from './invoke.ts';
import { bindHost } from './invoke.ts';
export const makeOAuthWebHandler: HostFactory<typeof createOAuthWebHandlerSDK> =
	bindHost(createOAuthWebHandlerSDK);

import { createWebMiddleware as createWebhooksWebHandlerSDK } from '@octokit/webhooks';
export const makeWebhooksWebHandler: HostFactory<typeof createWebhooksWebHandlerSDK> =
	bindHost(createWebhooksWebHandlerSDK);
