import type { Clock } from 'effect';
import { Effect, Schema } from 'effect';
import type { JwtClaimsPolicy, VerifyJwtErrorCode } from 'micro509/jose';
import { createRemoteJwksKeyResolver, verifyJwt } from 'micro509/jose';
import type { GitHubOptions } from '../http/model.ts';

const validHeader = Schema.is(
	Schema.Struct({
		kid: Schema.NonEmptyString,
		crit: Schema.optional(Schema.Never),
		b64: Schema.optional(Schema.Never),
	}),
);

export type OidcVerificationFailure = 'InvalidToken' | 'KeyRequestFailed' | 'UnknownKey' | 'ClaimMismatch';

function verificationFailure(code: VerifyJwtErrorCode): OidcVerificationFailure {
	switch (code) {
		case 'jwks_unavailable':
		case 'jwks_malformed':
		case 'key_resolution_failed':
		case 'key_unsuitable':
		case 'ambiguous_key':
			return 'KeyRequestFailed';
		case 'key_not_found':
			return 'UnknownKey';
		case 'expired':
		case 'not_yet_valid':
		case 'issued_in_future':
		case 'audience_mismatch':
		case 'token_too_old':
			return 'ClaimMismatch';
		default:
			return 'InvalidToken';
	}
}

export function makeIssuerJwtVerifier(
	url: string,
	transport: GitHubOptions['fetch'],
	clock: Clock.Clock,
	claims: Omit<JwtClaimsPolicy, 'now'>,
) {
	const key = createRemoteJwksKeyResolver({
		url,
		transport,
		now: () => clock.currentTimeMillisUnsafe(),
		defaultTtlMs: 300_000,
		maxTtlMs: 300_000,
		cooldownMs: 30_000,
	});
	return Effect.fnUntraced(function* (token: string) {
		const verified = yield* Effect.tryPromise({
			try: (signal) =>
				verifyJwt(token, {
					algorithms: ['RS256'],
					key,
					tokenType: { ifPresent: 'JWT', match: 'exact' },
					claims: { ...claims, now: () => new Date(clock.currentTimeMillisUnsafe()) },
					signal,
				}),
			catch: (): OidcVerificationFailure => 'InvalidToken',
		});
		if (!verified.ok) return yield* Effect.fail(verificationFailure(verified.code));
		if (!validHeader(verified.value.header.members)) return yield* Effect.fail('InvalidToken' as const);
		return verified.value.claims;
	});
}
