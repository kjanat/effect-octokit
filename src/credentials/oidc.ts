import type { Clock } from 'effect';
import { Data, Effect, Redacted, Schema } from 'effect';
import type { JsonValue, JwksTransport, JwtClaimsPolicy, VerifyJwtErrorCode } from 'micro509/jose';
import { createRemoteJwksKeyResolver, verifyJwt } from 'micro509/jose';

export type SignedOidcClaims = Readonly<Record<string, JsonValue | undefined>>;

export const OidcMetadata = Schema.Struct({
	iss: Schema.NonEmptyString,
	sub: Schema.NonEmptyString,
	aud: Schema.NonEmptyString,
	iat: Schema.Finite,
	nbf: Schema.Finite,
	exp: Schema.Finite,
	jti: Schema.NonEmptyString,
});

export class OidcVerificationError extends Data.TaggedError('OidcVerificationError')<{
	readonly reason:
		| 'InvalidConfiguration'
		| 'UnknownIssuer'
		| 'InvalidToken'
		| 'ClaimMismatch'
		| 'JwksUnavailable'
		| 'MalformedJwks'
		| 'UnknownKey'
		| 'AmbiguousKey'
		| 'UnsuitableKey'
		| 'KeyResolutionFailed';
}> {}

export const invalidOidcToken = () => new OidcVerificationError({ reason: 'InvalidToken' });

export function oidcTokenValue(token: string | Redacted.Redacted<string>) {
	return typeof token === 'string' ? token : Redacted.value(token);
}

export function decodeOidcClaims<Claims>(schema: Schema.Decoder<Claims>) {
	const decode = Schema.decodeUnknownEffect(schema);
	return (input: unknown) =>
		Effect.suspend(() => decode(input)).pipe(
			Effect.mapError(invalidOidcToken),
			Effect.catchDefect(() => Effect.fail(invalidOidcToken())),
		);
}

const validHeader = Schema.is(
	Schema.Struct({
		kid: Schema.NonEmptyString,
		crit: Schema.optional(Schema.Never),
		b64: Schema.optional(Schema.Never),
	}),
);

function verificationReason(code: VerifyJwtErrorCode): OidcVerificationError['reason'] {
	switch (code) {
		case 'jwks_unavailable':
			return 'JwksUnavailable';
		case 'jwks_malformed':
			return 'MalformedJwks';
		case 'key_resolution_failed':
			return 'KeyResolutionFailed';
		case 'key_unsuitable':
			return 'UnsuitableKey';
		case 'ambiguous_key':
			return 'AmbiguousKey';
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

/** The Actions and workload profiles share compact RS256 signing and remote key handling. */
export function makeRs256OidcVerifier(
	url: string,
	transport: JwksTransport | undefined,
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
			catch: invalidOidcToken,
		});
		if (!verified.ok) return yield* new OidcVerificationError({ reason: verificationReason(verified.code) });
		if (!validHeader(verified.value.header.members)) return yield* invalidOidcToken();
		return verified.value;
	});
}
