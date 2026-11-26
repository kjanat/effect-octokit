export { createAppAuth } from '@octokit/auth-app';
export { createOAuthAppAuth } from '@octokit/auth-oauth-app';
export { createOAuthDeviceAuth } from '@octokit/auth-oauth-device';
export { createOAuthUserAuth, requiresBasicAuth } from '@octokit/auth-oauth-user';
export { createTokenAuth } from '@octokit/auth-token';
export { createUnauthenticatedAuth } from '@octokit/auth-unauthenticated';
export type { CallbackAuth } from './callback.ts';
export { createCallbackAuth } from './callback.ts';
export type { DeviceOptions, DeviceVerification } from './device.ts';
export { authenticateDevice } from './device.ts';
export * from './strategies.ts';

import type { StrategyOptions } from '@octokit/auth-app';
import { createAppAuth } from '@octokit/auth-app';
import type {
	GitHubAppStrategyOptions,
	GitHubAuthInterface,
	OAuthAppAuthInterface,
	OAuthAppStrategyOptions,
} from '@octokit/auth-oauth-app';
import { createOAuthAppAuth } from '@octokit/auth-oauth-app';
import { Effect } from 'effect';
import type { OctokitError } from '../../effect/errors/index.ts';
import { classifyError } from '../../effect/errors/index.ts';
import type { BoundOAuthAppStrategy } from './strategies.ts';
import { bindAppStrategy, bindOAuthAppStrategy } from './strategies.ts';

export function makeAppAuth(options: StrategyOptions) {
	return Effect.try({ try: () => bindAppStrategy(createAppAuth(options)), catch: classifyError });
}
export function makeOAuthAppAuth(
	options: OAuthAppStrategyOptions,
): Effect.Effect<BoundOAuthAppStrategy<OAuthAppAuthInterface>, OctokitError>;
export function makeOAuthAppAuth(
	options: GitHubAppStrategyOptions,
): Effect.Effect<BoundOAuthAppStrategy<GitHubAuthInterface>, OctokitError>;
export function makeOAuthAppAuth(options: OAuthAppStrategyOptions | GitHubAppStrategyOptions) {
	return Effect.try({
		try: () =>
			options.clientType === 'github-app'
				? bindOAuthAppStrategy(createOAuthAppAuth(options))
				: bindOAuthAppStrategy(createOAuthAppAuth(options)),
		catch: classifyError,
	});
}
