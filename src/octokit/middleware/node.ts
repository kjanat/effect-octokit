export { createNodeMiddleware as createAppNodeMiddleware } from '@octokit/app';
export { createNodeMiddleware as createOAuthNodeMiddleware, sendNodeResponse } from '@octokit/oauth-app';
export { createNodeMiddleware as createWebhooksNodeMiddleware } from '@octokit/webhooks';
export { invoke } from './invoke.ts';

import { createNodeMiddleware as createAppNodeHandlerSDK } from '@octokit/app';
import type { HostFactory } from './invoke.ts';
import { bindHost } from './invoke.ts';
export const makeAppNodeHandler: HostFactory<typeof createAppNodeHandlerSDK> =
	bindHost(createAppNodeHandlerSDK);

import { createNodeMiddleware as createOAuthNodeHandlerSDK } from '@octokit/oauth-app';
export const makeOAuthNodeHandler: HostFactory<typeof createOAuthNodeHandlerSDK> =
	bindHost(createOAuthNodeHandlerSDK);

import { createNodeMiddleware as createWebhooksNodeHandlerSDK } from '@octokit/webhooks';
export const makeWebhooksNodeHandler: HostFactory<typeof createWebhooksNodeHandlerSDK> = bindHost(
	createWebhooksNodeHandlerSDK,
);
