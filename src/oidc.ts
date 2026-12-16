import type { Redacted } from 'effect';
import { Clock, Effect, Predicate, Schema } from 'effect';
import type { JwksTransport } from 'micro509/jose';
import { decodeJwtUnverified, MAX_CLOCK_TOLERANCE_SECONDS } from 'micro509/jose';
import type { SignedOidcClaims } from './credentials/oidc.ts';
import {
	decodeOidcClaims,
	invalidOidcToken,
	makeRs256OidcVerifier,
	OidcMetadata,
	OidcVerificationError,
	oidcTokenValue,
} from './credentials/oidc.ts';

export { OidcVerificationError };
export type WorkloadOidcMetadata = typeof OidcMetadata.Type;

export interface WorkloadOidcIssuer {
	readonly issuer: string;
	readonly jwksUrl: string;
	readonly claims: Schema.Decoder<unknown>;
}

type WorkloadIssuers = Readonly<Record<string, WorkloadOidcIssuer>>;
type ProviderKey<Issuers> = keyof Issuers & (string | number);

export type WorkloadOidcIdentity<Issuers extends WorkloadIssuers> = {
	[Provider in ProviderKey<Issuers>]: {
		readonly provider: `${Provider}`;
		readonly metadata: WorkloadOidcMetadata;
		readonly claims: Issuers[Provider]['claims']['Type'];
		readonly signedClaims: SignedOidcClaims;
	};
}[ProviderKey<Issuers>];

export interface WorkloadOidcVerifierOptions<Issuers extends WorkloadIssuers = WorkloadIssuers> {
	readonly audience: string;
	readonly issuers: Issuers;
	readonly maxAgeSeconds: number;
	readonly clockToleranceSeconds?: number;
	readonly fetch?: JwksTransport;
}

const invalidConfiguration = () => new OidcVerificationError({ reason: 'InvalidConfiguration' });
const decodeMetadata = decodeOidcClaims(OidcMetadata);
const decodeOptions = Schema.decodeUnknownEffect(
	Schema.Struct({
		audience: Schema.String.check(Schema.isPattern(/\S/u)),
		maxAgeSeconds: Schema.Finite.check(Schema.isGreaterThan(0)),
		clockToleranceSeconds: Schema.optional(
			Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: MAX_CLOCK_TOLERANCE_SECONDS })),
		),
		issuers: Schema.Record(
			Schema.String.check(Schema.isPattern(/\S/u)),
			Schema.Struct({
				issuer: Schema.String.check(Schema.isPattern(/^https:\/\/[^/?#@\\\s]+(?:\/[^?#\\\s]*)?$/u)),
				jwksUrl: Schema.NonEmptyString,
				claims: Schema.declare((input): input is WorkloadOidcIssuer['claims'] => Schema.isSchema(input)),
			}),
		),
		fetch: Schema.optional(Schema.declare((input): input is JwksTransport => Predicate.isFunction(input))),
	}),
	{ onExcessProperty: 'error' },
);

/** Verifies the RS256 workload profile and decodes each issuer's application claims. */
export const makeWorkloadOidcVerifier = Effect.fn('makeWorkloadOidcVerifier')(function* <
	const Issuers extends WorkloadIssuers,
>(options: WorkloadOidcVerifierOptions<Issuers>) {
	const {
		audience,
		maxAgeSeconds,
		clockToleranceSeconds = 0,
		issuers,
		fetch,
	} = yield* decodeOptions(options).pipe(Effect.mapError(invalidConfiguration));
	const clock = yield* Clock.Clock;
	const verifiers = new Map<
		string,
		(token: string) => Effect.Effect<WorkloadOidcIdentity<Issuers>, OidcVerificationError>
	>();
	for (const [provider, { issuer, jwksUrl, claims }] of Object.entries(issuers)) {
		if (verifiers.has(issuer)) return yield* invalidConfiguration();
		const verify = yield* Effect.try({
			try: () => {
				new URL(issuer);
				return makeRs256OidcVerifier(jwksUrl, fetch, clock, {
					issuer,
					audience,
					maxAgeSeconds,
					clockToleranceSeconds,
				});
			},
			catch: invalidConfiguration,
		});
		const decode = decodeOidcClaims(claims);
		verifiers.set(
			issuer,
			Effect.fnUntraced(function* (token: string) {
				const verified = yield* verify(token);
				const metadata = yield* decodeMetadata(verified.registered);
				if (metadata.exp <= metadata.iat)
					return yield* new OidcVerificationError({ reason: 'ClaimMismatch' });
				const signedClaims = verified.claims;
				const claims = yield* decode(structuredClone(signedClaims));
				// Each stored verifier closes over the decoder from its own provider entry.
				return { provider, metadata, claims, signedClaims } as WorkloadOidcIdentity<Issuers>;
			}),
		);
	}
	if (!verifiers.size) return yield* invalidConfiguration();

	return Effect.fn('verifyWorkloadOidcToken')(function* (secret: string | Redacted.Redacted<string>) {
		const token = oidcTokenValue(secret);
		const decoded = decodeJwtUnverified(token);
		if (!decoded.ok) return yield* invalidOidcToken();
		// The unsigned issuer only selects the verifier. That verifier checks the signed issuer.
		const issuer = decoded.value.claims.iss;
		const verify = typeof issuer === 'string' ? verifiers.get(issuer) : undefined;
		if (!verify) return yield* new OidcVerificationError({ reason: 'UnknownIssuer' });
		return yield* verify(token);
	});
});
