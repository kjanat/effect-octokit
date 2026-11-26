import type { OAuthAppStrategyOptions } from '@octokit/auth-oauth-device';
import { createOAuthDeviceAuth } from '@octokit/auth-oauth-device';
import { request } from '@octokit/request';
import { Effect } from 'effect';
import { withCallback } from '../../effect/execution/index.ts';

export type DeviceVerification = Parameters<OAuthAppStrategyOptions['onVerification']>[0];

export type DeviceOptions = {
	clientId: string;
	baseUrl?: string;
	fetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
} & ({ clientType: 'github-app'; scopes?: never } | { clientType?: 'oauth-app'; scopes?: string[] });

type DeviceGrant =
	| import('@octokit/auth-oauth-device').OAuthAppAuthentication
	| import('@octokit/auth-oauth-device').GitHubAppAuthentication
	| import('@octokit/auth-oauth-device').GitHubAppAuthenticationWithExpiration;

export const authenticateDevice = Effect.fn('GitHub.authenticateDevice')(function* <E, R>(
	options: DeviceOptions,
	onVerification: (challenge: DeviceVerification) => Effect.Effect<unknown, E, R>,
) {
	return yield* withCallback<DeviceGrant, E, R>(async (signal, invoke) => {
		const transport = request.defaults({
			...(options.baseUrl && { baseUrl: options.baseUrl }),
			request: {
				signal,
				fetch: (input: RequestInfo | URL, init?: RequestInit) => {
					signal.throwIfAborted();
					return (options.fetch ?? globalThis.fetch)(input, { ...init, signal });
				},
			},
		});
		const verify = (challenge: DeviceVerification) => invoke(() => onVerification(challenge));
		const common = { clientId: options.clientId, request: transport, onVerification: verify };
		return options.clientType === 'github-app'
			? createOAuthDeviceAuth({ ...common, clientType: 'github-app' })({ type: 'oauth' })
			: createOAuthDeviceAuth({ ...common, scopes: options.scopes })({ type: 'oauth' });
	});
});
