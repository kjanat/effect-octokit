import { expect, test } from 'bun:test';
import { Effect, Predicate, Schema, SchemaGetter } from 'effect';
import { TestClock } from 'effect/testing';
import { KnownActionsOidcClaims } from '../../src/actions/oidc-claims.ts';
import {
	ActionsOidcClaims,
	ActionsOidcError,
	actionsOidcPolicy,
	makeActionsOidcIdentityVerifier,
	makeActionsOidcVerifier,
} from '../../src/actions.ts';
import { makeWorkloadOidcVerifier, OidcVerificationError } from '../../src/oidc.ts';
import discovery from './fixtures/github-actions-oidc.v1.json' with { type: 'json' };
// https://docs.github.com/en/actions/concepts/security/openid-connect#understanding-the-oidc-token
import example from './fixtures/github-actions-oidc-example.json' with { type: 'json' };
import { oidcSigningFixture } from './oidc-fixtures.ts';

const signing = oidcSigningFixture();
const audience = 'https://worker.example/deploy';
const mainRef = 'refs/heads/main';
const tagRef = 'refs/tags/v1.0.0';
const sha = 'a'.repeat(40);
const caller = 'octo-org/octo-repo/.github/workflows/publish.yml';
const called = 'octo-org/automation/.github/workflows/deploy.yml@refs/heads/main';
const base = {
	iss: discovery.issuer,
	aud: audience,
	jti: 'unique',
	iat: 0,
	nbf: 0,
	exp: 600,
	sub: 'repo:octo-org/octo-repo:ref:refs/heads/main',
	ref: mainRef,
	sha,
	repository: 'octo-org/octo-repo',
	repository_id: '74',
	repository_owner_id: '65',
	repository_owner: 'octo-org',
	actor: 'octocat',
	actor_id: '12',
	run_id: '314',
	run_number: '10',
	run_attempt: '1',
	check_run_id: '528',
	workflow: 'Publish',
	workflow_ref: `${caller}@${mainRef}`,
	workflow_sha: sha,
	event_name: 'push',
	ref_type: 'branch',
	repository_visibility: 'public',
} as const;
const branch = {
	...base,
	runner_environment: 'github-hosted',
	ref_protected: 'false',
	head_ref: '',
	base_ref: '',
} as const;
const tag = {
	...base,
	sub: 'repo:octo-org@65/octo-repo@74:ref:refs/tags/v1.0.0',
	ref: tagRef,
	workflow_ref: `${caller}@${tagRef}`,
	ref_type: 'tag',
	ref_protected: 'true',
	runner_environment: 'github-hosted',
} as const;
const pullRequest = {
	...base,
	sub: 'repo:octo-org/octo-repo:pull_request',
	event_name: 'pull_request',
	ref: 'refs/pull/42/merge',
	workflow_ref: `${caller}@refs/pull/42/merge`,
	head_ref: 'feature/update',
	base_ref: 'main',
	runner_environment: 'github-hosted',
} as const;
const environment = {
	...base,
	sub: 'repository_owner:octo-org:environment:Production%3AV1',
	environment: 'Production:V1',
	environment_node_id: 'EN_kwExampleNode',
	runner_environment: 'github-hosted',
} as const;
const reusable = {
	...base,
	job_workflow_ref: called,
	job_workflow_sha: 'b'.repeat(40),
} as const;
const rerun = {
	...base,
	run_attempt: '2',
	check_run_id: '645',
	runner_environment: 'self-hosted',
} as const;
const enterprise = {
	...base,
	enterprise: 'acme',
	enterprise_id: '987',
	issuer_scope: 'enterprise:acme',
	repository_visibility: 'internal',
} as const;
const properties = {
	...base,
	repo_property_team: 'platform',
	repo_property_regions: 'us-east-1,eu-west-1',
	repo_property_pci_compliant: 'true',
	repo_property_empty: '',
	future_claim: { labels: ['signed'] },
} as const;
const release = {
	...tag,
	sub: 'repo:octo-org@65/octo-repo@74:environment:production',
	environment: 'production',
	job_workflow_ref: called,
	job_workflow_sha: reusable.job_workflow_sha,
} as const;

const contexts = [branch, tag, pullRequest, environment, reusable, rerun, enterprise, properties, release];

test('the Actions schema models every claim in the versioned discovery fixture', () => {
	const keys = Object.keys(KnownActionsOidcClaims.fields).toSorted();
	expect(keys).toEqual(discovery.claims_supported.toSorted());
	const exercised = new Set(contexts.flatMap((context) => Object.keys(context)));
	expect(keys.filter((name) => !exercised.has(name))).toEqual([]);
});

test('verifies independent Actions contexts and preserves signed data outside the provider schema', async () => {
	let requests = 0;
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcIdentityVerifier({
				audience,
				fetch: async (url) => {
					expect(url).toBe(discovery.jwks_uri);
					requests++;
					return Response.json({ keys: [signing.jwk] });
				},
			});
			for (const context of contexts) {
				const identity = yield* verify(signing.token(context));
				expect(identity.signedClaims).toEqual(context);
				expect(identity.claims.sub).toBe(context.sub);
				for (const [name, value] of Object.entries(context)) {
					if (name === 'future_claim') continue;
					expect(identity.claims).toHaveProperty(name, value);
				}
			}
			const branchIdentity = yield* verify(signing.token(branch));
			const reusableIdentity = yield* verify(signing.token(reusable));
			expect(branchIdentity.claims.head_ref).toBe('');
			expect(branchIdentity.claims.job_workflow_ref).toBeUndefined();
			expect(reusableIdentity.claims.workflow_ref).toBe(`${caller}@${mainRef}`);
			expect(reusableIdentity.claims.job_workflow_ref).toBe(called);
			const propertyIdentity = yield* verify(signing.token(properties));
			expect(propertyIdentity.claims.repo_property_regions).toBe('us-east-1,eu-west-1');
			expect(propertyIdentity.claims.repo_property_missing).toBeUndefined();
			expect(propertyIdentity.claims).not.toHaveProperty('future_claim');
			expect(propertyIdentity.signedClaims.future_claim).toEqual({ labels: ['signed'] });
			expect(requests).toBe(1);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('composes exact, membership, presence, absence and predicates on one verified identity', async () => {
	let requests = 0;
	const releasePolicy = actionsOidcPolicy({
		repository_owner_id: '65',
		repository_visibility: 'public',
		ref_type: 'tag',
		ref_protected: 'true',
		runner_environment: 'github-hosted',
		environment: 'production',
		event_name: ['push', 'workflow_dispatch'],
		job_workflow_ref: { presence: 'required' },
	});
	const reusablePolicy = actionsOidcPolicy({
		job_workflow_ref: { test: (ref) => ref === called },
		job_workflow_sha: reusable.job_workflow_sha,
		workflow_ref: { test: (ref) => ref.startsWith(caller) },
	});
	const pullRequestPolicy = actionsOidcPolicy({
		event_name: 'pull_request',
		base_ref: 'main',
		head_ref: { test: (ref) => ref.startsWith('feature/') },
		environment: { presence: 'absent' },
	});
	const releaseOrPullRequest = Predicate.or(Predicate.and(releasePolicy, reusablePolicy), pullRequestPolicy);

	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcIdentityVerifier({
				audience,
				fetch: async () => {
					requests++;
					return Response.json({ keys: [signing.jwk] });
				},
			});
			const releaseIdentity = (yield* verify(signing.token(release))).claims;
			expect(releasePolicy(releaseIdentity)).toBe(true);
			expect(reusablePolicy(releaseIdentity)).toBe(true);
			expect(releaseOrPullRequest(releaseIdentity)).toBe(true);
			expect(pullRequestPolicy(releaseIdentity)).toBe(false);
			expect(releaseOrPullRequest((yield* verify(signing.token(pullRequest))).claims)).toBe(true);

			const branchIdentity = (yield* verify(signing.token(branch))).claims;
			expect(releasePolicy(branchIdentity)).toBe(false);
			expect(reusablePolicy(branchIdentity)).toBe(false);
			expect(actionsOidcPolicy({ head_ref: '', base_ref: { presence: 'required' } })(branchIdentity)).toBe(
				true,
			);
			expect(actionsOidcPolicy({ head_ref: { presence: 'absent' } })(branchIdentity)).toBe(false);
			expect(actionsOidcPolicy({ head_ref: { presence: 'absent' } })(releaseIdentity)).toBe(true);
			expect(actionsOidcPolicy({ head_ref: '' })(releaseIdentity)).toBe(false);
			expect(actionsOidcPolicy({ environment: ['production'] })(branchIdentity)).toBe(false);
			expect(actionsOidcPolicy({ environment: { test: () => true } })(branchIdentity)).toBe(false);
			expect(actionsOidcPolicy({ environment: { presence: 'required' } })(branchIdentity)).toBe(false);
			expect(actionsOidcPolicy({})(releaseIdentity)).toBe(false);

			const custom = (yield* verify(signing.token(properties))).claims;
			expect(
				actionsOidcPolicy({
					repo_property_team: 'platform',
					repo_property_regions: { test: (regions) => regions.split(',').includes('us-east-1') },
					repo_property_empty: '',
				})(custom),
			).toBe(true);
			expect(actionsOidcPolicy({ repo_property_missing: { presence: 'required' } })(custom)).toBe(false);
			expect(requests).toBe(1);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('rejects malformed, missing or mismatched Actions claims and retains the repository-bound contract', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const fetch = async () => Response.json({ keys: [signing.jwk] });
			const verify = yield* makeActionsOidcIdentityVerifier({ audience, fetch });
			for (const overrides of [
				{ actor_id: 12 },
				{ check_run_id: 528 },
				{ run_number: 10 },
				{ environment_node_id: 42 },
				{ head_ref: false },
				{ runner_environment: 'third-party' },
				{ repository_visibility: 'open' },
				{ ref_protected: true },
				{ ref_type: 'commit' },
				{ repo_property_pci_compliant: true },
				{ repository: undefined },
				{ environment: '' },
				{ workflow_ref: '' },
				{ workflow_sha: null },
				{ sub: '' },
				{ iss: 'https://another.example' },
				{ aud: [audience] },
			]) {
				const token = signing.token({ ...release, ...overrides });
				const error = yield* Effect.flip(verify(token));
				expect(error.reason).toBe('InvalidToken');
				expect(JSON.stringify(error)).not.toContain(token);
			}
			expect((yield* Effect.flip(verify(signing.token({ ...release, aud: 'wrong' })))).reason).toBe(
				'ClaimMismatch',
			);

			const legacy = yield* makeActionsOidcVerifier({ audience, repository: base.repository, fetch });
			const oldResult = yield* legacy(signing.token({ ...branch, ref_protected: true }));
			expect(oldResult).not.toHaveProperty('actor');
			expect(oldResult).not.toHaveProperty('ref_protected');
			expect(oldResult.repository).toBe(base.repository);
			expect(
				(yield* Effect.flip(legacy(signing.token({ ...branch, repository: 'other/repo' })))).reason,
			).toBe('ClaimMismatch');
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('the public Actions schema and reusable policies compose with the workload verifier', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeWorkloadOidcVerifier({
				audience,
				maxAgeSeconds: 30,
				issuers: {
					github: { issuer: discovery.issuer, jwksUrl: discovery.jwks_uri, claims: ActionsOidcClaims },
				},
				fetch: async () => Response.json({ keys: [signing.jwk] }),
			});
			const identity = yield* verify(signing.token(properties));
			const policy = actionsOidcPolicy({ repository_owner_id: '65', repo_property_team: 'platform' });
			expect(policy(identity.claims)).toBe(true);
			expect(identity.signedClaims.future_claim).toEqual({ labels: ['signed'] });
			expect(identity.metadata.iss).toBe(discovery.issuer);

			const projected = yield* makeWorkloadOidcVerifier({
				audience,
				maxAgeSeconds: 30,
				issuers: {
					github: {
						issuer: discovery.issuer,
						jwksUrl: discovery.jwks_uri,
						claims: Schema.Struct({
							repository: Schema.String,
							future_claim: Schema.Struct({ labels: Schema.mutable(Schema.Array(Schema.String)) }),
						}).pipe(
							Schema.decodeTo(Schema.Struct({ project: Schema.String }), {
								decode: SchemaGetter.transform(({ repository, future_claim }) => {
									future_claim.labels.push('projection');
									return { project: repository };
								}),
								encode: SchemaGetter.transform(({ project }) => ({
									repository: project,
									future_claim: { labels: [] },
								})),
							}),
						),
					},
				},
				fetch: async () => Response.json({ keys: [signing.jwk] }),
			});
			const projection = yield* projected(signing.token(properties));
			expect(projection.claims).toEqual({ project: base.repository });
			expect(projection.signedClaims.repo_property_team).toBe('platform');
			expect(projection.signedClaims.future_claim).toEqual({ labels: ['signed'] });
			expect(projection.metadata.sub).toBe(base.sub);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each([
	['neither field', {}],
	['ref only', { workflow_ref: base.workflow_ref }],
	['SHA only', { workflow_sha: sha }],
	['both fields', { workflow_ref: base.workflow_ref, workflow_sha: sha }],
] as const)('verifies GitHub’s example with %s from the caller workflow', async (_, workflow) => {
	await Effect.runPromise(
		Effect.gen(function* () {
			yield* TestClock.setTime(example.iat * 1000);
			const options = { audience: example.aud, fetch: async () => Response.json({ keys: [signing.jwk] }) };
			const identity = yield* makeActionsOidcIdentityVerifier(options);
			const workload = yield* makeWorkloadOidcVerifier({
				...options,
				maxAgeSeconds: 30,
				issuers: {
					github: { issuer: discovery.issuer, jwksUrl: discovery.jwks_uri, claims: ActionsOidcClaims },
				},
			});
			const legacy = yield* makeActionsOidcVerifier({ ...options, repository: example.repository });
			const payload = { ...example, ...workflow };
			const jwt = signing.token(payload);
			const hasRef = 'workflow_ref' in workflow;
			const hasSha = 'workflow_sha' in workflow;
			for (const { claims, signedClaims } of [yield* identity(jwt), yield* workload(jwt)]) {
				expect(signedClaims).toEqual(payload);
				expect(claims.job_workflow_ref).toBe(example.job_workflow_ref);
				expect(actionsOidcPolicy({ workflow_ref: { presence: 'required' } })(claims)).toBe(hasRef);
				expect(actionsOidcPolicy({ workflow_sha: { presence: 'required' } })(claims)).toBe(hasSha);
				expect(actionsOidcPolicy({ workflow_ref: base.workflow_ref, workflow_sha: sha })(claims)).toBe(
					hasRef && hasSha,
				);
			}
			if (hasRef && hasSha) {
				const claims = yield* legacy(jwt);
				expect(claims.workflow_ref).toBe(base.workflow_ref);
				expect(claims.workflow_sha).toBe(sha);
			} else {
				expect((yield* Effect.flip(legacy(jwt))).reason).toBe('InvalidToken');
			}
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('uses the same error type for configuration and verification within each Actions profile', async () => {
	const identity = await Effect.runPromise(Effect.flip(makeActionsOidcIdentityVerifier({ audience: ' ' })));
	expect(identity).toBeInstanceOf(OidcVerificationError);
	expect(identity.reason).toBe('InvalidConfiguration');
	const legacy = await Effect.runPromise(
		Effect.flip(makeActionsOidcVerifier({ audience: ' ', repository: base.repository })),
	);
	expect(legacy).toBeInstanceOf(ActionsOidcError);
	expect(legacy.reason).toBe('InvalidConfiguration');
});
