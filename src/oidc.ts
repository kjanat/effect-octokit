import { Clock, Data, Effect, Redacted, Schema } from 'effect';
import { decodeJwtUnverified, MAX_CLOCK_TOLERANCE_SECONDS } from 'micro509/jose';
import type { OidcVerificationFailure } from './credentials/oidc.ts';
import { makeIssuerJwtVerifier } from './credentials/oidc.ts';
import type { GitHubOptions, Secret } from './http/model.ts';

/** Common signed OIDC claims. Extend this schema with the claims your authorization uses. */
export const OidcClaims = Schema.Struct({
	iss: Schema.NonEmptyString,
	sub: Schema.NonEmptyString,
	aud: Schema.NonEmptyString,
	iat: Schema.Finite,
	nbf: Schema.Finite,
	exp: Schema.Finite,
	jti: Schema.NonEmptyString,
});
export type OidcClaims = typeof OidcClaims.Type;

export interface OidcIssuer {
	readonly issuer: string;
	readonly jwksUrl: string;
}

export interface OidcVerifierOptions<Claims> extends Pick<GitHubOptions, 'fetch'> {
	readonly audience: string;
	readonly issuers: readonly OidcIssuer[];
	readonly maxAgeSeconds: number;
	readonly clockToleranceSeconds?: number;
	readonly claims: Schema.Decoder<Claims>;
}

export class OidcVerificationError extends Data.TaggedError('OidcVerificationError')<{
	readonly reason: OidcVerificationFailure | 'InvalidConfiguration' | 'UnknownIssuer';
}> {}

const invalidConfiguration = () => new OidcVerificationError({ reason: 'InvalidConfiguration' });
const invalidToken = () => new OidcVerificationError({ reason: 'InvalidToken' });
const decodeCommonClaims = Schema.decodeUnknownEffect(OidcClaims);

export const makeOidcVerifier = Effect.fn('GitHub.makeOidcVerifier')(function* <Claims>(
	options: OidcVerifierOptions<Claims>,
) {
	const { audience, maxAgeSeconds, clockToleranceSeconds = 0 } = options;
	if (
		!audience.trim() ||
		!options.issuers.length ||
		!Number.isFinite(maxAgeSeconds) ||
		maxAgeSeconds <= 0 ||
		!Number.isFinite(clockToleranceSeconds) ||
		clockToleranceSeconds < 0 ||
		clockToleranceSeconds > MAX_CLOCK_TOLERANCE_SECONDS
	)
		return yield* invalidConfiguration();
	const clock = yield* Clock.Clock;
	const verifiers = new Map<string, ReturnType<typeof makeIssuerJwtVerifier>>();
	for (const { issuer, jwksUrl } of options.issuers) {
		if (verifiers.has(issuer)) return yield* invalidConfiguration();
		const verify = yield* Effect.try({
			try: () => {
				const url = new URL(issuer);
				if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
					throw Error();
				return makeIssuerJwtVerifier(jwksUrl, options.fetch, clock, {
					issuer,
					audience,
					maxAgeSeconds,
					clockToleranceSeconds,
				});
			},
			catch: invalidConfiguration,
		});
		verifiers.set(issuer, verify);
	}
	const decodeClaims = Schema.decodeUnknownEffect(options.claims);
	return Effect.fn('GitHub.verifyOidcToken')(function* (secret: Secret) {
		const token = typeof secret === 'string' ? secret : Redacted.value(secret);
		const decoded = decodeJwtUnverified(token);
		if (!decoded.ok) return yield* invalidToken();
		// The unsigned issuer is used only to select a configured verifier.
		const issuer = decoded.value.claims.iss;
		const verify = typeof issuer === 'string' ? verifiers.get(issuer) : undefined;
		if (!verify) return yield* new OidcVerificationError({ reason: 'UnknownIssuer' });
		const verified = yield* verify(token).pipe(
			Effect.mapError((reason) => new OidcVerificationError({ reason })),
		);
		const claims = yield* decodeCommonClaims(verified).pipe(Effect.mapError(invalidToken));
		if (claims.aud !== audience || claims.exp <= claims.iat)
			return yield* new OidcVerificationError({ reason: 'ClaimMismatch' });
		return yield* decodeClaims(verified).pipe(Effect.mapError(invalidToken));
	});
});
