import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import {
	ActionsOidcClaims,
	ActionsOidcError,
	actionsOidcPolicy,
	makeActionsOidcIdentityVerifier,
	makeActionsOidcVerifier,
	requestActionsOidcToken,
} from '@kjanat/effect-octokit/actions';
import { appJwt, importAppPrivateKey, makeApp } from '@kjanat/effect-octokit/app';
import { makeWorkloadOidcVerifier, OidcVerificationError } from '@kjanat/effect-octokit/oidc';
import { ConfigProvider, Effect, Redacted, Schema } from 'effect';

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
const repositoryClaims = await run(verifyJob(signedJob));
const requiredCaller: [string, string] = [repositoryClaims.workflow_ref, repositoryClaims.workflow_sha];
assert.deepEqual(requiredCaller, [claims.workflow_ref, claims.workflow_sha]);
assert.deepEqual(repositoryClaims, claims);

const gitlabIssuer = 'https://gitlab.example';
const buildIssuer = 'https://build.example';
const gitlabKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const gitlabJwk = {
	...gitlabKeys.publicKey.export({ format: 'jwk' }),
	kid: jwk.kid,
	use: 'sig',
	alg: 'RS256',
};
const buildKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const buildJwk = { ...buildKeys.publicKey.export({ format: 'jwk' }), kid: jwk.kid, use: 'sig', alg: 'RS256' };
const issuer = claims.iss;
const workloadIssuers = {
	github: {
		issuer,
		jwksUrl: `${issuer}/.well-known/jwks`,
		claims: ActionsOidcClaims,
	},
	gitlab: {
		issuer: gitlabIssuer,
		jwksUrl: `${gitlabIssuer}/oauth/discovery/keys`,
		claims: Schema.Struct({ project: Schema.String, jti: Schema.FiniteFromString }).pipe(
			Schema.encodeKeys({ project: 'job_project_path' }),
		),
	},
	build: {
		issuer: buildIssuer,
		jwksUrl: `${buildIssuer}/keys`,
		claims: Schema.Struct({ image: Schema.String }),
	},
};
const keyRequests: string[] = [];
const verifyWorkload = await run(
	makeWorkloadOidcVerifier({
		audience: 'registry',
		maxAgeSeconds: 600,
		issuers: workloadIssuers,
		fetch: async (url) => {
			keyRequests.push(url);
			if (url === workloadIssuers.github.jwksUrl) return Response.json({ keys: [jwk] });
			if (url === workloadIssuers.gitlab.jwksUrl) return Response.json({ keys: [gitlabJwk] });
			assert.equal(url, workloadIssuers.build.jwksUrl);
			return Response.json({ keys: [buildJwk] });
		},
	}),
);

function signWorkload(body: object, key: typeof privateKey) {
	const input = `${encode({ kid: jwk.kid, alg: 'RS256' })}.${encode(body)}`;
	return `${input}.${sign('RSA-SHA256', Buffer.from(input), key).toString('base64url')}`;
}
const standard = { aud: 'registry', iat: now, nbf: now, exp: now + 300, jti: '73' };
const githubIdentity = await run(
	verifyWorkload(
		signWorkload(
			{
				...claims,
				...standard,
				iss: issuer,
				sub: 'repo:example/project',
				repository: 'example/project',
			},
			privateKey,
		),
	),
);
assert.ok(githubIdentity.provider === 'github');
assert.equal(githubIdentity.claims.repository, 'example/project');
const secondGitHubIdentity = await run(
	verifyWorkload(
		signWorkload(
			{
				...claims,
				...standard,
				iss: issuer,
				sub: 'repo:example/other',
				repository: 'example/other',
			},
			privateKey,
		),
	),
);
assert.ok(secondGitHubIdentity.provider === 'github');
assert.equal(secondGitHubIdentity.claims.repository, 'example/other');
const gitlabIdentity = await run(
	verifyWorkload(
		signWorkload(
			{
				...standard,
				iss: gitlabIssuer,
				sub: 'project_path:example/project',
				job_project_path: 'example/project',
			},
			gitlabKeys.privateKey,
		),
	),
);
assert.ok(gitlabIdentity.provider === 'gitlab');
assert.deepEqual(gitlabIdentity.claims, { project: 'example/project', jti: 73 });
assert.deepEqual(gitlabIdentity.metadata, {
	...standard,
	iss: gitlabIssuer,
	sub: 'project_path:example/project',
});
const buildIdentity = await run(
	verifyWorkload(
		signWorkload(
			{
				...standard,
				iss: buildIssuer,
				sub: 'image:example/project',
				image: 'example/project',
			},
			buildKeys.privateKey,
		),
	),
);
assert.ok(buildIdentity.provider === 'build');
assert.equal(buildIdentity.claims.image, 'example/project');
assert.deepEqual(
	keyRequests,
	Object.values(workloadIssuers).map(({ jwksUrl }) => jwksUrl),
);

export function checkProviderNarrowing(identity: Effect.Success<ReturnType<typeof verifyWorkload>>) {
	if (identity.provider === 'gitlab') {
		// @ts-expect-error The GitLab decoder does not provide a GitHub repository field.
		return identity.claims.repository;
	}
	if (identity.provider === 'build') {
		// @ts-expect-error The build decoder does not provide a GitLab project field.
		return identity.claims.project;
	}
	return identity.claims.repository;
}

export const checkMissingDecoder = makeWorkloadOidcVerifier({
	audience: 'registry',
	maxAgeSeconds: 600,
	issuers: {
		// @ts-expect-error Every configured issuer requires its own claims decoder.
		build: { issuer: buildIssuer, jwksUrl: workloadIssuers.build.jwksUrl },
	},
});

const verifyActionsIdentity = await run(
	makeActionsOidcIdentityVerifier({
		audience: 'registry',
		fetch: async () => Response.json({ keys: [jwk] }),
	}),
);
const fullActionsIdentity = await run(
	verifyActionsIdentity(
		signWorkload(
			{
				...claims,
				...standard,
				ref_protected: 'true',
				repository_visibility: 'public',
				run_number: '10',
				runner_environment: 'github-hosted',
				repo_property_team: 'platform',
				future_addition: ['signed'],
			},
			privateKey,
		),
	),
);
const protection: 'true' | 'false' | undefined = fullActionsIdentity.claims.ref_protected;
assert.equal(protection, 'true');
assert.equal(fullActionsIdentity.claims.run_number, '10');
assert.deepEqual(fullActionsIdentity.signedClaims.future_addition, ['signed']);
assert.ok(
	actionsOidcPolicy({
		ref_protected: 'true',
		event_name: ['push', 'workflow_dispatch'],
		runner_environment: { presence: 'required' },
		repo_property_team: { test: (team) => team.startsWith('platform') },
	})(fullActionsIdentity.claims),
);

const noCaller = signWorkload(
	{
		...claims,
		...standard,
		workflow_ref: undefined,
		workflow_sha: undefined,
		job_workflow_ref: 'example/automation/.github/workflows/build.yml@refs/heads/main',
	},
	privateKey,
);
const job = await run(verifyActionsIdentity(noCaller));
assert.ok(
	actionsOidcPolicy({
		workflow_ref: { presence: 'absent' },
		workflow_sha: { presence: 'absent' },
		job_workflow_ref: { presence: 'required' },
	})(job.claims),
);
const workloadJob = await run(verifyWorkload(noCaller));
assert.ok(workloadJob.provider === 'github');
// @ts-expect-error The identity verifier cannot guarantee a caller ref.
const optionalRef: string = job.claims.workflow_ref;
// @ts-expect-error The workload verifier uses the same optional caller SHA.
const optionalSha: string = workloadJob.claims.workflow_sha;
assert.equal(optionalRef, undefined);
assert.equal(optionalSha, undefined);

const unavailable = { audience: 'worker', fetch: async () => new Response(null, { status: 503 }) };
const identityVerifier = await run(makeActionsOidcIdentityVerifier(unavailable));
const repositoryVerifier = await run(
	makeActionsOidcVerifier({ ...unavailable, repository: claims.repository }),
);
const identityError: OidcVerificationError = await run(Effect.flip(identityVerifier(signedJob)));
const repositoryError: ActionsOidcError = await run(Effect.flip(repositoryVerifier(signedJob)));
assert.ok(identityError instanceof OidcVerificationError);
assert.equal(identityError.reason, 'JwksUnavailable');
assert.ok(repositoryError instanceof ActionsOidcError);
assert.equal(repositoryError.reason, 'KeyRequestFailed');

export const invalidActionsPolicies = [
	// @ts-expect-error Claim names use GitHub's wire spelling.
	actionsOidcPolicy({ runnerEnvironment: 'github-hosted' }),
	// @ts-expect-error GitHub emits ref_protected as a string.
	actionsOidcPolicy({ ref_protected: true }),
	// @ts-expect-error Claim membership must use values from the same claim type.
	actionsOidcPolicy({ repository_visibility: ['public', 'external'] }),
	// @ts-expect-error GitHub's run number is a string.
	actionsOidcPolicy({ run_number: { test: (number: number) => number > 0 } }),
	// @ts-expect-error Repository property values are strings.
	actionsOidcPolicy({ repo_property_team: [42] }),
	// @ts-expect-error The signed audience is a required claim.
	actionsOidcPolicy({ aud: { presence: 'absent' } }),
];
