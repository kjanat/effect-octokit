import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { GitHubError } from '@kjanat/effect-octokit';
import {
	ActionsOidcError,
	makeActionsOidcVerifier,
	requestActionsOidcToken,
} from '@kjanat/effect-octokit/actions';
import { appJwt, importAppPrivateKey, makeApp } from '@kjanat/effect-octokit/app';
import { ConfigProvider, Effect, Redacted } from 'effect';

const run = Effect.runPromise;
const runner = ConfigProvider.layer(
	ConfigProvider.fromUnknown({
		ACTIONS_ID_TOKEN_REQUEST_URL: 'https://runner.actions.githubusercontent.com/job',
		ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'runner-token',
	}),
);
const token = await run(
	requestActionsOidcToken('worker', { fetch: async () => Response.json({ value: 'job-token' }) }).pipe(
		Effect.provide(runner),
	),
);
assert.equal(Redacted.value(token), 'job-token');

const app = await run(
	makeApp({
		jwt: Effect.succeed('external-jwt'),
		clientOptions: {
			fetch: async (_, init) => {
				assert.equal(new Headers(init.headers).get('authorization'), 'Bearer external-jwt');
				return Response.json({ id: 1 });
			},
		},
	}),
);
assert.equal((await run(app.client.request('GET /app'))).data?.id, 1);

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
const sign = appJwt({ appId: 1, privateKey: pem });
const verifier = makeActionsOidcVerifier({ audience: 'worker', repository: 'example/project' });
if (process.argv[2] === 'with-micro509') {
	const [header, payload, signature] = Redacted.value(await run(sign)).split('.');
	assert.ok(
		verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, 'base64url')),
	);
	assert.equal(typeof (await run(verifier)), 'function');
} else {
	const importError = await run(Effect.flip(importAppPrivateKey(pem)));
	assert.ok(importError instanceof GitHubError);
	assert.match(importError.message, /micro509/);
	const signingError = await run(Effect.flip(sign));
	assert.ok(signingError instanceof GitHubError);
	assert.match(signingError.message, /micro509/);
	const verifierError = await run(Effect.flip(verifier));
	assert.ok(verifierError instanceof ActionsOidcError);
	assert.equal(verifierError.reason, 'MissingDependency');
}
