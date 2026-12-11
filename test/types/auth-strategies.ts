import type { createAppAuth } from '@octokit/auth-app';
import type { GitHubAuthInterface } from '@octokit/auth-oauth-app';
import { Effect } from 'effect';
import type { OctokitError } from '../../src/effect/errors/index.ts';
import {
	bindAppStrategy,
	bindOAuthAppStrategy,
	bindStrategy,
	createStrategy,
} from '../../src/octokit/auth/strategies.ts';

const custom = Object.assign(async (_options: { factory: () => string }) => 123, {
	hook: async (_options: { factory: () => string }) => 456,
});
const auth = bindStrategy(custom);
const result: Effect.Effect<number, OctokitError> = auth({ factory: () => 'ignored' });
const hookResult: Effect.Effect<number, OctokitError> = auth.hook({ factory: () => 'ignored' });
// @ts-expect-error The custom strategy returns a number, regardless of its factory option.
const wrong: Effect.Effect<string, OctokitError> = result;
// @ts-expect-error A hook also retains its actual result type.
const wrongHook: Effect.Effect<string, OctokitError> = hookResult;

export { wrong, wrongHook };

declare const rawApp: ReturnType<typeof createAppAuth>;
declare const rawGitHubOAuth: GitHubAuthInterface;
declare const createJwt: () => Promise<{ jwt: string; expiresAt: string }>;

const appAuth = bindAppStrategy(rawApp);
const githubOAuth = bindOAuthAppStrategy(rawGitHubOAuth);

export const appAuthentication = appAuth({ type: 'app', createJwt });
export const oauthAuthentication = githubOAuth({ type: 'oauth-app' });
// @ts-expect-error The SDK needs an explicit type to select the JWT strategy.
export const missingAppType = appAuth({ createJwt });
// @ts-expect-error The SDK reads the authentication type even for GitHub clients.
export const missingOAuthType = githubOAuth();

const genericApp = bindStrategy(rawApp);
const genericOAuth = bindStrategy(rawGitHubOAuth);
// @ts-expect-error The generic binder still requires a discriminator for SDK App auth.
export const missingGenericAppType = genericApp();
// @ts-expect-error OAuth App auth likewise requires a discriminator.
export const missingGenericOAuthType = genericOAuth();

export const createdApp = createStrategy(() => rawApp).pipe(
	Effect.map((auth) => {
		// @ts-expect-error Creating an SDK App strategy also requires the authentication type when called.
		void auth();
		return auth({ type: 'app', createJwt });
	}),
);

type AppAuth = typeof rawApp;
type CustomAppOptions = { type: 'custom'; code: string };
type ExtendedApp = AppAuth & {
	(options: CustomAppOptions, context: string): Promise<{ own: true }>;
	(options: { type: 'custom-factory'; factory: () => 'value' }): Promise<number>;
	<T>(options: { type: 'installation'; factory: (context: { custom: true }) => T }): Promise<T>;
	hook: AppAuth['hook'] & ((options: CustomAppOptions) => Promise<'custom-hook'>);
};
declare const extendedApp: ExtendedApp;
const customOptions: CustomAppOptions = { type: 'custom', code: 'code' };

export const extendedResult: Effect.Effect<{ own: true }, OctokitError> = bindStrategy(extendedApp)(
	customOptions,
	'context',
);
export const extendedHook: Effect.Effect<'custom-hook', OctokitError> =
	bindAppStrategy(extendedApp).hook(customOptions);
export const extendedFactory: Effect.Effect<'custom-factory', OctokitError> = bindStrategy(extendedApp)({
	type: 'installation',
	factory: (_context: { custom: true }) => 'custom-factory' as const,
});
export const createdExtended = createStrategy(() => extendedApp).pipe(
	Effect.map((auth): Effect.Effect<{ own: true }, OctokitError> => auth(customOptions, 'context')),
);

const extended = bindAppStrategy(extendedApp);
export const extendedJwt = extended({ type: 'app', createJwt });
export const extendedOAuth = extended({ type: 'oauth-app' });
export const nonGenericFactory: Effect.Effect<number, OctokitError> = extended({
	type: 'custom-factory',
	factory: () => 'value' as const,
});
// @ts-expect-error The SDK still needs an explicit type on extended strategies.
export const missingExtendedAppType = extended({ createJwt });

type UnknownResultApp = AppAuth &
	((options: { type: 'custom-unknown'; factory: () => string }) => Promise<unknown>);
declare const unknownResultApp: UnknownResultApp;
const unknownFactoryResult = bindStrategy(unknownResultApp)({
	type: 'custom-unknown',
	factory: () => 'ignored',
});
// @ts-expect-error An unknown SDK result does not establish a factory-result contract.
export const wrongUnknownFactory: Effect.Effect<string, OctokitError> = unknownFactoryResult;

type FourMore = {
	(options: { type: 'a' }): Promise<'a'>;
	(options: { type: 'b' }): Promise<'b'>;
	(options: { type: 'c' }): Promise<'c'>;
	(options: { type: 'd' }): Promise<'d'>;
};
declare const extendedGithub: GitHubAuthInterface & FourMore;
declare const oauthWithFourCalls: import('@octokit/auth-oauth-app').OAuthAppAuthInterface & FourMore;
export const standardGithub = bindStrategy(extendedGithub)({ type: 'oauth-app' });
export const standardOAuth = bindStrategy(oauthWithFourCalls)({ type: 'oauth-app' });
