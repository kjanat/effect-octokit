import { Effect } from 'effect';
import { App, OAuthApp, Octokit } from 'octokit';
import { fromApp } from '../../src/octokit/apps/index.ts';
import { fromOAuthApp } from '../../src/octokit/oauth/index.ts';
import * as oauth from '../../src/octokit/oauth/standalone.ts';

const custom = Octokit.plugin(() => ({ customPlugin: true as const }));
const app = fromApp(
	new App({
		appId: 1,
		privateKey: 'unused',
		Octokit: custom,
		oauth: { clientId: 'id', clientSecret: 'secret' },
	}),
);
const installation = app.getInstallationOctokit(1);
type Installation = Effect.Success<typeof installation>;
declare const child: Installation;
child.use((raw) => {
	const marker: true = raw.customPlugin;
	return marker;
});
app.oauth.getWebFlowAuthorizationUrl({ state: 'chosen' });
// @ts-expect-error GitHub App authorization does not accept scopes.
app.oauth.getWebFlowAuthorizationUrl({ scopes: ['repo'] });
const user = app.oauth.getUserOctokit({ token: 'token' });
type User = Effect.Success<typeof user>;
declare const userClient: User;
userClient.use((raw) => {
	const marker: true = raw.customPlugin;
	return marker;
});
const oauthApp = fromOAuthApp(new OAuthApp({ clientId: 'id', clientSecret: 'secret', Octokit: custom }));
oauthApp.getWebFlowAuthorizationUrl({ scopes: ['repo'] });
oauthApp.createToken({ code: 'code' });
oauthApp.createToken({ onVerification: () => {}, scopes: ['repo'] });
oauth.exchangeWebFlowCode({ clientType: 'oauth-app', clientId: 'id', clientSecret: 'secret', code: 'code' });
oauth.exchangeWebFlowCode({ clientType: 'github-app', clientId: 'id', clientSecret: 'secret', code: 'code' });
oauth.exchangeDeviceCode({ clientType: 'oauth-app', clientId: 'id', code: 'code', scopes: ['repo'] });
oauth.exchangeDeviceCode({ clientType: 'github-app', clientId: 'id', clientSecret: 'secret', code: 'code' });
// @ts-expect-error GitHub App device flows do not accept scopes.
oauth.exchangeDeviceCode({ clientType: 'github-app', clientId: 'id', code: 'code', scopes: ['repo'] });

import { App as StandaloneApp } from '@octokit/app';
import { OAuthApp as StandaloneOAuthApp } from '@octokit/oauth-app';

const standaloneApp = fromApp(new StandaloneApp({ appId: 1, privateKey: 'unused' }));
standaloneApp.getInstallationOctokit(123);
standaloneApp.oauth.getUserOctokit({ token: 'user' });
const standaloneOAuth = fromOAuthApp(new StandaloneOAuthApp({ clientId: 'id', clientSecret: 'secret' }));
standaloneOAuth.getUserOctokit({ token: 'user', scopes: [] });
standaloneOAuth.on('token.created', (event) => Effect.succeed(event.token));
