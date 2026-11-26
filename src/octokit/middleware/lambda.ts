import { createAWSLambdaAPIGatewayV2Handler } from '@octokit/oauth-app';
import { normalizeEvent } from './lambda-event.ts';

export { invoke } from './invoke.ts';

type Handler = ReturnType<typeof createAWSLambdaAPIGatewayV2Handler>;

export function createOAuthAWSLambdaAPIGatewayV2Handler(
	...args: Parameters<typeof createAWSLambdaAPIGatewayV2Handler>
): Handler {
	const handler = createAWSLambdaAPIGatewayV2Handler(...args);
	return (event) => handler(normalizeEvent(event));
}

import type { HostFactory } from './invoke.ts';
import { bindHost } from './invoke.ts';
export const makeOAuthLambdaHandler: HostFactory<typeof createOAuthAWSLambdaAPIGatewayV2Handler> = bindHost(
	createOAuthAWSLambdaAPIGatewayV2Handler,
);
