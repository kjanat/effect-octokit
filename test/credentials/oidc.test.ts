import { expect, test } from 'bun:test';
import { ConfigProvider, Effect, Redacted } from 'effect';
import { TestClock } from 'effect/testing';
import { makeActionsOidcVerifier, requestActionsOidcToken } from '../../src/actions.ts';
import { encodeClaims, oidcSigningFixture } from './oidc-fixtures.ts';

const audience = 'https://worker.example/receive?a=1&b=2';
const runner = 'https://runner.actions.githubusercontent.com/job?api-version=2&audience=stale';
const config = (url = runner) =>
	ConfigProvider.layer(
		ConfigProvider.fromUnknown({
			ACTIONS_ID_TOKEN_REQUEST_URL: url,
			ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'runner-secret',
		}),
	);

test('requests a redacted ID token for one audience and preserves runner parameters', async () => {
	const token = await Effect.runPromise(
		requestActionsOidcToken(audience, {
			fetch: async (url, init) => {
				expect(new URL(url).searchParams.getAll('audience')).toEqual([audience]);
				expect(new URL(url).searchParams.get('api-version')).toBe('2');
				expect(new Headers(init.headers).get('authorization')).toBe('Bearer runner-secret');
				expect(init.redirect).toBe('error');
				return Response.json({ value: 'secret-jwt' });
			},
		}).pipe(Effect.provide(config())),
	);
	expect(Redacted.value(token)).toBe('secret-jwt');
	expect(JSON.stringify(token)).not.toContain('secret-jwt');
});

test('rejects invalid runner configuration before sending credentials and redacts failed requests', async () => {
	let calls = 0;
	const request = requestActionsOidcToken(audience, {
		fetch: async () => {
			calls++;
			throw Error('runner-secret');
		},
	});
	for (const url of [
		'invalid',
		'https://actions.githubusercontent.com.example/',
		runner.replace('https:', 'http:'),
		runner.replace('runner.', 'user@runner.'),
	]) {
		const error = await Effect.runPromise(Effect.flip(request.pipe(Effect.provide(config(url)))));
		expect(error.reason).toBe('InvalidConfiguration');
	}
	expect(calls).toBe(0);
	const failure = await Effect.runPromise(Effect.flip(request.pipe(Effect.provide(config()))));
	expect(failure.reason).toBe('TokenRequestFailed');
	expect(JSON.stringify(failure)).not.toContain('runner-secret');
	for (const response of [new Response(null, { status: 302 }), Response.json({ value: '' })]) {
		const result = await Effect.runPromise(
			requestActionsOidcToken(audience, { fetch: async () => response }).pipe(
				Effect.provide(config()),
				Effect.flip,
			),
		);
		expect(result.reason).toBe('TokenRequestFailed');
	}
});

const issuer = 'https://token.actions.githubusercontent.com';
const policy = {
	audience,
	repository: 'org/repo',
	repositoryId: '321',
	ref: 'refs/heads/main',
	workflowRef: 'org/repo/.github/workflows/build.yml@refs/heads/main',
};
const claims = {
	iss: issuer,
	sub: 'repo:org/repo:ref:refs/heads/main',
	aud: audience,
	nbf: 0,
	iat: 0,
	exp: 600,
	jti: 'unique',
	repository: policy.repository,
	repository_id: policy.repositoryId,
	repository_owner_id: '123',
	ref: policy.ref,
	workflow_ref: policy.workflowRef,
	sha: 'a'.repeat(40),
	workflow_sha: 'b'.repeat(40),
	run_id: '89',
	run_attempt: '1',
	event_name: 'push',
} as const;
const { jwk, token: signToken } = oidcSigningFixture();
function token(overrides: object = {}, header: object = {}) {
	return signToken({ ...claims, ...overrides }, header);
}

test('uses the pinned JWKS, shares concurrent fetches, throttles unknown keys and expires cached keys', async () => {
	let calls = 0;
	let kid = 'one';
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcVerifier({
				...policy,
				fetch: async (url, init) => {
					expect(url).toBe(`${issuer}/.well-known/jwks`);
					expect(init.redirect).toBe('manual');
					calls++;
					return Response.json({ keys: [{ ...jwk, kid }] });
				},
			});
			const jwt = token({}, { jku: 'https://example.invalid/', jwk: {} });
			const verified = yield* Effect.all([verify(jwt), verify(Redacted.make(jwt))], { concurrency: 2 });
			expect(verified).toEqual([claims, claims]);
			expect(calls).toBe(1);
			kid = 'two';
			const rotated = token({}, { kid });
			expect((yield* Effect.flip(verify(rotated))).reason).toBe('UnknownKey');
			expect(calls).toBe(1);
			yield* TestClock.adjust('30 seconds');
			expect((yield* verify(rotated)).run_id).toBe('89');
			expect((yield* Effect.flip(verify(jwt))).reason).toBe('UnknownKey');
			expect((yield* Effect.flip(verify(token({}, { kid: 'three' })))).reason).toBe('UnknownKey');
			expect(calls).toBe(2);
			yield* TestClock.adjust('5 minutes');
			yield* verify(rotated);
			expect(calls).toBe(3);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('rejects invalid typ before fetching keys and accepts absent typ or exact JWT', async () => {
	let requests = 0;
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcVerifier({
				...policy,
				fetch: async () => {
					requests++;
					return Response.json({ keys: [jwk] });
				},
			});
			for (const typ of ['other', 'jwt', 'application/JWT', 'JWT ', null]) {
				const jwt = token({}, { typ });
				const error = yield* Effect.flip(verify(jwt));
				expect(error.reason).toBe('InvalidToken');
				expect(JSON.stringify(error)).not.toContain(jwt);
			}
			expect(requests).toBe(0);
			expect(yield* verify(token({}, { typ: undefined }))).toEqual(claims);
			expect(yield* verify(token({}, { typ: 'JWT' }))).toEqual(claims);
			expect(requests).toBe(1);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('checks signatures, signed claims, times and policy on every call', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcVerifier({
				...policy,
				fetch: async () => Response.json({ keys: [jwk] }),
			});
			const original = token();
			const forged = original.replace(encodeClaims(claims), encodeClaims({ ...claims, run_id: '90' }));
			for (const jwt of [
				forged,
				'invalid',
				'x.y.z',
				`${original}=`,
				token({ iss: 'https://example.invalid' }),
				token({ run_id: 1 }),
				token({}, { alg: 'none' }),
				token({}, { alg: 'RS384' }),
				token({}, { kid: undefined }),
				token({}, { b64: true }),
				token({ aud: [audience] }),
				token({}, { crit: ['unexpected'] }),
			]) {
				const error = yield* Effect.flip(verify(jwt));
				expect(error.reason).toBe('InvalidToken');
				expect(JSON.stringify(error)).not.toContain(jwt);
			}
			for (const mismatch of [
				{ aud: 'other' },
				{ exp: 0 },
				{ iat: 1 },
				{ nbf: 1 },
				{ repository: 'other' },
				{ repository_id: 'other' },
				{ ref: 'other' },
				{ workflow_ref: 'other' },
			]) {
				expect((yield* Effect.flip(verify(token(mismatch)))).reason).toBe('ClaimMismatch');
			}
			expect((yield* verify(original)).repository).toBe(policy.repository);
			yield* TestClock.adjust('10 minutes');
			expect((yield* Effect.flip(verify(original))).reason).toBe('ClaimMismatch');
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('fails closed on unavailable, duplicate, malformed or unsuitable keys and retries after failure', async () => {
	const responses = [
		new Response(null, { status: 502 }),
		Response.json({ keys: [jwk, jwk] }),
		Response.json({ keys: 'invalid' }),
		Response.json({ keys: [{ ...jwk, use: 'enc' }] }),
		Response.json({ keys: [{ ...jwk, n: 'AA' }] }),
	];
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcVerifier({
				...policy,
				fetch: async () => responses.shift() ?? Response.json({ keys: [jwk] }),
			});
			while (responses.length) {
				expect((yield* Effect.flip(verify(token({ exp: 3600 })))).reason).toBe('KeyRequestFailed');
				yield* TestClock.adjust('5 minutes');
			}
			expect(yield* verify(token({ exp: 3600 }))).toEqual({ ...claims, exp: 3600 });
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('rejects missing runner variables and empty trust settings', async () => {
	const absent = ConfigProvider.layer(ConfigProvider.fromUnknown({}));
	const missing = await Effect.runPromise(
		requestActionsOidcToken(audience).pipe(Effect.provide(absent), Effect.flip),
	);
	expect(missing.reason).toBe('InvalidConfiguration');
	for (const options of [
		{ ...policy, audience: '' },
		{ ...policy, repository: ' ' },
	]) {
		const failure = await Effect.runPromise(Effect.flip(makeActionsOidcVerifier(options)));
		expect(failure.reason).toBe('InvalidConfiguration');
	}
});

test('rejects stale keys during outages and retries after a failed refresh', async () => {
	let available = true;
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcVerifier({
				...policy,
				fetch: async () => (available ? Response.json({ keys: [jwk] }) : new Response(null, { status: 503 })),
			});
			const jwt = token();
			yield* verify(jwt);
			yield* TestClock.adjust('5 minutes');
			available = false;
			expect((yield* Effect.flip(verify(jwt))).reason).toBe('KeyRequestFailed');
			available = true;
			expect((yield* Effect.flip(verify(jwt))).reason).toBe('KeyRequestFailed');
			yield* TestClock.adjust('30 seconds');
			expect(yield* verify(jwt)).toEqual(claims);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('rejects empty sets, respects no-store and refuses JWKS redirects', async () => {
	const responses = [
		Response.redirect('https://untrusted.example/keys'),
		Response.json({ keys: [] }),
		Response.json({ keys: [jwk] }, { headers: { 'cache-control': 'no-store' } }),
	];
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcVerifier({
				...policy,
				fetch: async () => responses.shift() ?? Response.json({ keys: [jwk] }),
			});
			expect((yield* Effect.flip(verify(token()))).reason).toBe('KeyRequestFailed');
			yield* TestClock.adjust('30 seconds');
			expect((yield* Effect.flip(verify(token()))).reason).toBe('UnknownKey');
			yield* TestClock.adjust('5 minutes');
			expect(yield* verify(token())).toEqual(claims);
			expect((yield* Effect.flip(verify(token()))).reason).toBe('KeyRequestFailed');
			yield* TestClock.adjust('30 seconds');
			expect(yield* verify(token())).toEqual(claims);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('interrupting the last verification cancels the JWKS request', async () => {
	const started = Promise.withResolvers<AbortSignal>();
	const verify = await Effect.runPromise(
		makeActionsOidcVerifier({
			...policy,
			fetch: async (_, { signal }) => {
				if (!signal) throw Error('Expected cancellation signal');
				started.resolve(signal);
				return new Promise<Response>((_, reject) => {
					signal.addEventListener('abort', () => reject(Error('aborted')), { once: true });
				});
			},
		}),
	);
	const controller = new AbortController();
	const verification = Effect.runPromiseExit(verify(token()), { signal: controller.signal });
	const request = await started.promise;
	controller.abort();
	expect((await verification)._tag).toBe('Failure');
	expect(request.aborted).toBe(true);
});

test('keeps the Actions issuer, integer times and existing freshness rules', async () => {
	await Effect.runPromise(
		Effect.gen(function* () {
			const verify = yield* makeActionsOidcVerifier({
				...policy,
				fetch: async (url) => {
					expect(url).toBe(`${issuer}/.well-known/jwks`);
					return Response.json({ keys: [jwk] });
				},
			});
			expect(yield* verify(token({ iat: -86_400 }))).toEqual({ ...claims, iat: -86_400 });
			for (const overrides of [{ iss: 'https://gitlab.com' }, { iat: -0.5 }, { nbf: -0.5 }, { exp: 60.5 }]) {
				expect((yield* Effect.flip(verify(token(overrides)))).reason).toBe('InvalidToken');
			}
			expect((yield* Effect.flip(verify(token({ nbf: 0.1 })))).reason).toBe('ClaimMismatch');
			expect((yield* Effect.flip(verify(token({ repository: 'org/other' })))).reason).toBe('ClaimMismatch');
		}).pipe(Effect.provide(TestClock.layer())),
	);
});
