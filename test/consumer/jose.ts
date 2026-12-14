import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { makeActionsOidcVerifier, requestActionsOidcToken } from '@kjanat/effect-octokit/actions';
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
const imported = await run(importAppPrivateKey(pem));
assert.equal(imported.extractable, false);
const jwt = await run(appJwt({ appId: 1, privateKey: imported }));
const [header, payload, signature] = Redacted.value(jwt).split('.');
assert.ok(
	verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, 'base64url')),
);

const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'one', use: 'sig', alg: 'RS256' };
const verifyJob = await run(
	makeActionsOidcVerifier({
		audience: 'worker',
		repository: 'example/project',
		fetch: async () => Response.json({ keys: [jwk] }),
	}),
);
const now = Math.floor(Date.now() / 1000);
const claims = {
	iss: 'https://token.actions.githubusercontent.com',
	sub: 'repo:example/project:ref:refs/heads/main',
	aud: 'worker',
	iat: now,
	nbf: now,
	exp: now + 300,
	jti: 'unique',
	repository: 'example/project',
	repository_id: '123',
	repository_owner_id: '456',
	ref: 'refs/heads/main',
	sha: 'a'.repeat(40),
	workflow_ref: 'example/project/.github/workflows/build.yml@refs/heads/main',
	workflow_sha: 'b'.repeat(40),
	run_id: '789',
	run_attempt: '1',
	event_name: 'push',
};
const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url');
const input = `${encode({ kid: jwk.kid, alg: jwk.alg })}.${encode(claims)}`;
const signedJob = `${input}.${sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}`;
assert.deepEqual(await run(verifyJob(signedJob)), claims);
