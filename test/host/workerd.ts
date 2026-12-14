import { makeGitHub } from '@kjanat/effect-octokit';
import { makeActionsOidcVerifier } from '@kjanat/effect-octokit/actions';
import { appJwt, importAppPrivateKey } from '@kjanat/effect-octokit/app';
import { makeInMemoryETagCache } from '@kjanat/effect-octokit/etag';
import { operation } from '@kjanat/effect-octokit/rest/repos';
import { Effect, Result, Schema } from 'effect';
import { Base64, Base64Url } from 'effect/encoding';

const run = Effect.runPromise;

async function verifyWorkerCrypto() {
	const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
	const pair = await crypto.subtle.generateKey(
		{ ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
		true,
		['sign', 'verify'],
	);
	const der = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
	const pem = `-----BEGIN PRIVATE KEY-----\n${Base64.encode(new Uint8Array(der))}\n-----END PRIVATE KEY-----`;
	const privateKey = await run(importAppPrivateKey(pem));
	await run(appJwt({ appId: 1, privateKey }));

	const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
	const now = Math.floor(Date.now() / 1000);
	const claims = {
		iss: 'https://token.actions.githubusercontent.com',
		sub: 'repo:org/repo:ref:refs/heads/main',
		aud: 'worker',
		iat: now,
		nbf: now,
		exp: now + 60,
		jti: 'local',
		repository: 'org/repo',
		repository_id: '1',
		repository_owner_id: '2',
		ref: 'refs/heads/main',
		sha: 'abc',
		run_id: '3',
		run_attempt: '1',
		workflow_ref: 'org/repo/.github/workflows/test.yml@refs/heads/main',
		workflow_sha: 'abc',
		event_name: 'push',
	};
	const header = Base64Url.encode(JSON.stringify({ alg: 'RS256', kid: 'local' }));
	const input = `${header}.${Base64Url.encode(JSON.stringify(claims))}`;
	const signature = await crypto.subtle.sign(algorithm, privateKey, new TextEncoder().encode(input));
	const verify = await run(
		makeActionsOidcVerifier({
			audience: claims.aud,
			repository: claims.repository,
			fetch: async () => Response.json({ keys: [{ ...jwk, kid: 'local' }] }),
		}),
	);
	const verified = await run(verify(`${input}.${Base64Url.encode(new Uint8Array(signature))}`));
	if (verified.run_id !== claims.run_id) throw Error('OIDC claims mismatch');
}

export default {
	async test() {
		await verifyWorkerCrypto();
		const repo = operation('repos/get');
		const params = Schema.decodeSync(repo.parameters)({ owner: 'org', repo: 'repo' });
		const github = await run(
			makeGitHub({
				etagCache: makeInMemoryETagCache(),
				fetch: async (url, init) => {
					if (url.endsWith('/user'))
						return new Response(null, { status: 429, headers: { 'retry-after': '2' } });
					if (new Headers(init.headers).get('if-none-match') === '"v1"')
						return new Response(null, { status: 304, headers: { 'x-revalidated': 'yes' } });
					return Response.json({ id: 1 }, { headers: { etag: '"v1"' } });
				},
			}),
		);
		const read = github.request(repo.route, params);
		await run(read);
		const restored = await run(read);
		if (restored.data.id !== 1 || restored.headers['x-revalidated'] !== 'yes') throw Error('ETag mismatch');
		const result = await run(Effect.result(github.request('GET /user')));
		if (Result.isSuccess(result)) throw Error('Expected a rate limit failure');
		const failure = structuredClone(result.failure.toWorkflowFailure());
		if (failure.kind !== 'SecondaryRateLimit' || failure.retryAfterMs !== 2000)
			throw Error('Rate limit mismatch');
	},
};
