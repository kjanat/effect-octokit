import { expect, test } from 'bun:test';
import { inspect } from 'node:util';
import { Clock, Effect, Redacted, Schema, SchemaGetter } from 'effect';
import { TestClock } from 'effect/testing';
import {
	ActionsOidcError,
	makeActionsOidcIdentityVerifier,
	makeActionsOidcVerifier,
} from '../../src/actions.ts';
import type { WorkloadOidcIdentity, WorkloadOidcVerifierOptions } from '../../src/oidc.ts';
import { makeWorkloadOidcVerifier, OidcVerificationError } from '../../src/oidc.ts';
import { oidcSigningFixture } from './oidc-fixtures.ts';

const audience = 'https://registry.example/submit';
const standard = { aud: audience, iat: 0, nbf: 0, exp: 600, jti: 'unique' };
const github = oidcSigningFixture();
const gitlab = oidcSigningFixture();
const build = oidcSigningFixture();

const githubMetadata = {
	...standard,
	iss: 'https://token.actions.githubusercontent.com',
	sub: 'repo:org/repo',
};
const gitlabMetadata = {
	...standard,
	iss: 'https://gitlab.com',
	sub: 'project_path:group/release',
	jti: 'gitlab-jti',
};
const buildMetadata = { ...standard, iss: 'https://build.example', sub: 'build:package', jti: '123' };
const githubClaims = { repository: 'org/repo', ref: 'refs/heads/main' };
const gitlabClaims = { job_project_path: 'group/release', ref_path: 'refs/tags/v1' };
const buildClaims = { project: 'package' };

const issuers = {
	github: {
		issuer: githubMetadata.iss,
		jwksUrl: `${githubMetadata.iss}/.well-known/jwks`,
		claims: Schema.Struct({ repository: Schema.NonEmptyString, ref: Schema.NonEmptyString }),
	},
	gitlab: {
		issuer: gitlabMetadata.iss,
		jwksUrl: `${gitlabMetadata.iss}/oauth/discovery/keys`,
		claims: Schema.Struct({ job_project_path: Schema.NonEmptyString, ref_path: Schema.NonEmptyString }),
	},
	build: {
		issuer: buildMetadata.iss,
		jwksUrl: `${buildMetadata.iss}/keys`,
		claims: Schema.Struct({ project: Schema.NonEmptyString, jti: Schema.FiniteFromString }),
	},
};
const options = { audience, maxAgeSeconds: 60, clockToleranceSeconds: 5, issuers };
const githubOnly = { ...options, issuers: { github: issuers.github } };
const signedGithub = (overrides: object = {}) =>
	github.token({ ...githubMetadata, ...githubClaims, ...overrides });
const signedGitlab = (overrides: object = {}) =>
	gitlab.token({ ...gitlabMetadata, ...gitlabClaims, ...overrides });
const future = { labels: ['signed'] };
const signedBuild = build.token({ ...buildMetadata, ...buildClaims, future });

function acceptsPublisher(identity: WorkloadOidcIdentity<typeof issuers>, project: string, ref: string) {
	switch (identity.provider) {
		case 'github':
			return identity.claims.repository === project && identity.claims.ref === ref;
		case 'gitlab':
			return identity.claims.job_project_path === project && identity.claims.ref_path === ref;
		case 'build':
			return false;
	}
}

test('routes disjoint claims to each configured provider and shares only that issuer’s keys', async () => {
	const requests: string[] = [];
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeWorkloadOidcVerifier({
				...options,
				fetch: async (url, init) => {
					expect(init.redirect).toBe('manual');
					requests.push(url);
					switch (url) {
						case issuers.github.jwksUrl:
							return Response.json({ keys: [github.jwk] });
						case issuers.gitlab.jwksUrl:
							return Response.json({ keys: [gitlab.jwk] });
						case issuers.build.jwksUrl:
							return Response.json({ keys: [build.jwk] });
						default:
							throw Error('Unexpected JWKS URL');
					}
				},
			});
			const unknown = github.token(
				{ ...githubMetadata, iss: 'https://other.invalid' },
				{ jku: issuers.gitlab.jwksUrl },
			);
			expect((yield* Effect.flip(verify(unknown))).reason).toBe('UnknownIssuer');
			expect(requests).toEqual([]);

			const [first, second, project, third] = yield* Effect.all(
				[
					verify(signedGithub()),
					verify(Redacted.make(signedGithub({ repository: 'org/another' }))),
					verify(signedGitlab()),
					verify(signedBuild),
				],
				{ concurrency: 'unbounded' },
			);
			expect(acceptsPublisher(first, githubClaims.repository, githubClaims.ref)).toBe(true);
			expect(acceptsPublisher(second, 'org/another', githubClaims.ref)).toBe(true);
			expect(acceptsPublisher(second, githubClaims.repository, githubClaims.ref)).toBe(false);
			expect(acceptsPublisher(project, gitlabClaims.job_project_path, gitlabClaims.ref_path)).toBe(true);
			expect(acceptsPublisher(project, 'group/another-project', gitlabClaims.ref_path)).toBe(false);
			expect(acceptsPublisher(project, gitlabClaims.job_project_path, 'refs/tags/wrong')).toBe(false);
			expect(project).toEqual({
				provider: 'gitlab',
				claims: gitlabClaims,
				metadata: gitlabMetadata,
				signedClaims: { ...gitlabMetadata, ...gitlabClaims },
			});
			expect(third).toEqual({
				provider: 'build',
				claims: { ...buildClaims, jti: 123 },
				metadata: buildMetadata,
				signedClaims: { ...buildMetadata, ...buildClaims, future },
			});
			if (third.provider !== 'build') throw Error('Expected build identity');
			expect(third.claims.jti.toFixed(0)).toBe(third.metadata.jti);

			const wrongProviderFields = gitlab.token({ ...gitlabMetadata, ...githubClaims });
			const wrongGitHubKey = github.token({ ...gitlabMetadata, ...gitlabClaims });
			const wrongGitLabKey = gitlab.token({ ...githubMetadata, ...githubClaims });
			for (const jwt of [
				wrongProviderFields,
				wrongGitHubKey,
				wrongGitLabKey,
				signedGitlab({ ref_path: undefined }),
			]) {
				expect((yield* Effect.flip(verify(jwt))).reason).toBe('InvalidToken');
			}
			expect(requests.toSorted()).toEqual(
				Object.values(issuers)
					.map(({ jwksUrl }) => jwksUrl)
					.toSorted(),
			);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('retains verified metadata for a project-only projection and redacts failing transformations', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeWorkloadOidcVerifier({
				...options,
				issuers: { build: { ...issuers.build, claims: Schema.Struct({ project: Schema.NonEmptyString }) } },
				fetch: async () => Response.json({ keys: [build.jwk] }),
			});
			expect(yield* verify(signedBuild)).toEqual({
				provider: 'build',
				metadata: buildMetadata,
				claims: buildClaims,
				signedClaims: { ...buildMetadata, ...buildClaims, future },
			});

			const failingProject = Schema.String.pipe(
				Schema.decodeTo(Schema.String, {
					decode: SchemaGetter.transform((value) => {
						throw Error(`Sensitive builder detail: ${value}`);
					}),
					encode: SchemaGetter.transform((value) => value),
				}),
			);
			const failing = yield* makeWorkloadOidcVerifier({
				...options,
				issuers: { build: { ...issuers.build, claims: Schema.Struct({ project: failingProject }) } },
				fetch: async () => Response.json({ keys: [build.jwk] }),
			});
			const error = yield* Effect.flip(failing(signedBuild));
			expect(error.reason).toBe('InvalidToken');
			expect(inspect(error)).not.toContain('Sensitive builder detail');
			expect(JSON.stringify(error)).not.toContain(signedBuild);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('requires a single exact audience, identity and time claims, and enforces the workload lifetime', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeWorkloadOidcVerifier({
				...githubOnly,
				fetch: async () => Response.json({ keys: [github.jwk] }),
			});
			for (const overrides of [
				{ aud: [audience] },
				{ iat: undefined },
				{ nbf: undefined },
				{ exp: undefined },
				{ jti: undefined },
				{ nbf: undefined, jti: undefined },
				{ jti: '' },
				{ sub: undefined },
				{ sub: '' },
			]) {
				expect((yield* Effect.flip(verify(signedGithub(overrides)))).reason).toBe('InvalidToken');
			}
			for (const overrides of [
				{ aud: 'wrong-audience' },
				{ aud: undefined },
				{ exp: -6, iat: -30 },
				{ exp: 0 },
				{ exp: -1 },
				{ iat: -66 },
				{ nbf: 6 },
				{ iat: 6 },
			]) {
				expect((yield* Effect.flip(verify(signedGithub(overrides)))).reason).toBe('ClaimMismatch');
			}
			const mismatchedAlgorithm = github.token({ ...githubMetadata, ...githubClaims }, { alg: 'RS384' });
			expect((yield* Effect.flip(verify(mismatchedAlgorithm))).reason).toBe('InvalidToken');
			expect((yield* verify(signedGithub({ iat: 4.5, nbf: 4.5 }))).metadata.iat).toBe(4.5);
			expect((yield* verify(signedGithub({ iat: -65, exp: -4 }))).metadata.exp).toBe(-4);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('rejects ambiguous or malformed options before calling the transport', async () => {
	let requests = 0;
	await Effect.runPromise(
		Effect.gen(function* () {
			for (const invalid of [
				{ issuers: {} },
				{
					issuers: {
						github: issuers.github,
						duplicate: { ...issuers.github, jwksUrl: issuers.gitlab.jwksUrl },
					},
				},
				{ issuers: { github: issuers.github, '': issuers.gitlab } },
				{ issuers: { invalid: { ...issuers.github, issuer: 'https://example.com?' } } },
				{ issuers: { invalid: { ...issuers.github, issuer: 'https://example.com:invalid' } } },
				{ issuers: { invalid: { ...issuers.github, issuer: 'https://user@example.com' } } },
				{ issuers: { invalid: { ...issuers.github, jwksUrl: 'http://example.com/jwks' } } },
				{ issuers: { invalid: { ...issuers.github, claims: null } } },
				{ audience: ' ' },
				{ maxAgeSeconds: 0 },
				{ maxAgeSeconds: Infinity },
				{ clockToleranceSeconds: -1 },
				{ clockToleranceSeconds: 601 },
				{ fetch: 'invalid' },
			]) {
				const failure = yield* Effect.flip(
					makeWorkloadOidcVerifier({
						...githubOnly,
						fetch: async () => {
							requests++;
							return Response.json({ keys: [github.jwk] });
						},
						...invalid,
					} as WorkloadOidcVerifierOptions),
				);
				expect(failure.reason).toBe('InvalidConfiguration');
			}
			expect(requests).toBe(0);
		}),
	);
});

test('preserves detailed JWKS failures on both identity paths and maps only repository errors', async () => {
	const cases = [
		[
			'JwksUnavailable',
			() => {
				throw Error('private transport detail');
			},
		],
		['JwksUnavailable', () => new Response('private response', { status: 503 })],
		['JwksUnavailable', () => Response.redirect('https://untrusted.example/keys')],
		['MalformedJwks', () => Response.json({ keys: 'private response' })],
		['UnknownKey', () => Response.json({ keys: [{ ...github.jwk, kid: 'other' }] })],
		['AmbiguousKey', () => Response.json({ keys: [github.jwk, github.jwk] })],
		['UnsuitableKey', () => Response.json({ keys: [{ ...github.jwk, use: 'enc' }] })],
	] as const;
	await Effect.runPromise(
		Effect.gen(function* () {
			const token = signedGithub();
			const verifiers = (fetch: () => Promise<Response>) =>
				Effect.all({
					workload: makeWorkloadOidcVerifier({ ...githubOnly, fetch }),
					identity: makeActionsOidcIdentityVerifier({ audience, fetch }),
					legacy: makeActionsOidcVerifier({ audience, repository: githubClaims.repository, fetch }),
				});
			const check = Effect.fnUntraced(function* (
				{ workload, identity, legacy }: Effect.Success<ReturnType<typeof verifiers>>,
				reason: OidcVerificationError['reason'],
			) {
				const errors = [yield* Effect.flip(workload(token)), yield* Effect.flip(identity(token))];
				for (const error of errors) {
					expect(error).toBeInstanceOf(OidcVerificationError);
					expect(error.reason).toBe(reason);
				}
				const previous = yield* Effect.flip(legacy(token));
				expect(previous).toBeInstanceOf(ActionsOidcError);
				expect(previous.reason).toBe(reason === 'UnknownKey' ? 'UnknownKey' : 'KeyRequestFailed');
				for (const failure of [...errors, previous]) {
					for (const output of [JSON.stringify(failure), inspect(failure), String(failure)]) {
						expect(output).not.toContain(token);
						expect(output).not.toContain(github.jwk.n ?? 'key material');
						expect(output).not.toContain('private transport detail');
						expect(output).not.toContain('private resolver detail');
						expect(output).not.toContain('private response');
						expect(output).not.toContain('untrusted.example');
					}
				}
			});
			for (const [reason, reply] of cases) yield* check(yield* verifiers(async () => reply()), reason);

			const clock = yield* Clock.Clock;
			const broken = yield* verifiers(async () => Response.json({ keys: [github.jwk] })).pipe(
				Effect.provideService(Clock.Clock, {
					currentTimeMillis: clock.currentTimeMillis,
					currentTimeNanos: clock.currentTimeNanos,
					monotonicTimeNanos: clock.monotonicTimeNanos,
					currentTimeNanosUnsafe: () => clock.currentTimeNanosUnsafe(),
					monotonicTimeNanosUnsafe: () => clock.monotonicTimeNanosUnsafe(),
					sleep: (duration) => clock.sleep(duration),
					currentTimeMillisUnsafe: () => {
						throw Error('private resolver detail');
					},
				}),
			);
			yield* check(broken, 'KeyResolutionFailed');
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('expires keys, observes refresh cooldown and recovers when the issuer returns', async () => {
	let calls = 0;
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeWorkloadOidcVerifier({
				...githubOnly,
				fetch: async () => {
					calls++;
					return calls === 2 ? new Response(null, { status: 503 }) : Response.json({ keys: [github.jwk] });
				},
			});
			yield* verify(signedGithub());
			yield* TestClock.adjust('5 minutes');
			const fresh = signedGithub({ iat: 300 });
			expect((yield* Effect.flip(verify(fresh))).reason).toBe('JwksUnavailable');
			expect((yield* Effect.flip(verify(fresh))).reason).toBe('JwksUnavailable');
			expect(calls).toBe(2);
			yield* TestClock.adjust('30 seconds');
			expect((yield* verify(fresh)).provider).toBe('github');
			expect(calls).toBe(3);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('interrupting the workload verification aborts the last pending JWKS request', async () => {
	const started = Promise.withResolvers<AbortSignal>();
	const verify = await Effect.runPromise(
		makeWorkloadOidcVerifier({
			...githubOnly,
			fetch: async (_, { signal }) => {
				started.resolve(signal);
				return new Promise<Response>((_, reject) => {
					signal.addEventListener('abort', () => reject(Error('private cancellation detail')), {
						once: true,
					});
				});
			},
		}),
	);
	const controller = new AbortController();
	const result = Effect.runPromiseExit(verify(signedGithub()), { signal: controller.signal });
	const request = await started.promise;
	controller.abort();
	expect((await result)._tag).toBe('Failure');
	expect(request.aborted).toBe(true);
});
