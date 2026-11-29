import { createNodeMiddleware as createAppNodeMiddleware } from '@octokit/app';
import { createNodeMiddleware as createOAuthNodeMiddleware } from '@octokit/oauth-app';
import { createNodeMiddleware as createWebhooksNodeMiddleware } from '@octokit/webhooks';
import type { HostFactory } from './invoke.ts';
import { bindHost } from './invoke.ts';

export { sendNodeResponse } from '@octokit/oauth-app';
export { invoke } from './invoke.ts';
export { createAppNodeMiddleware, createOAuthNodeMiddleware, createWebhooksNodeMiddleware };

export const makeAppNodeHandler: HostFactory<typeof createAppNodeMiddleware> =
	bindHost(createAppNodeMiddleware);
export const makeOAuthNodeHandler: HostFactory<typeof createOAuthNodeMiddleware> =
	bindHost(createOAuthNodeMiddleware);
export const makeWebhooksNodeHandler: HostFactory<typeof createWebhooksNodeMiddleware> = bindHost(
	createWebhooksNodeMiddleware,
);
