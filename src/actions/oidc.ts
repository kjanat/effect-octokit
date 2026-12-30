import { Clock, Config, Data, Effect, Redacted, Schema } from 'effect';
import type { SignedOidcClaims } from '../credentials/oidc.ts';
import {
	decodeOidcClaims,
	makeRs256OidcVerifier,
	OidcVerificationError,
	oidcTokenValue,
} from '../credentials/oidc.ts';
import type { GitHubOptions, Secret } from '../index.ts';

import {
	ActionsOidcClaims,
	actionsOidcIssuer as issuer,
	RepositoryBoundActionsOidcClaims,
} from './oidc-claims.ts';

export type { ActionsOidcConditions } from './oidc-claims.ts';
export { ActionsOidcClaims, actionsOidcPolicy } from './oidc-claims.ts';

type Transport = Pick<GitHubOptions, 'fetch'>;

export class ActionsOidcError extends Data.TaggedError('ActionsOidcError')<{
	readonly reason:
		| 'InvalidConfiguration'
		| 'TokenRequestFailed'
		| 'KeyRequestFailed'
		| 'UnknownKey'
		| 'InvalidToken'
		| 'ClaimMismatch';
}> {}

const invalidConfiguration = () => new ActionsOidcError({ reason: 'InvalidConfiguration' });
const requestTokenResponse = Schema.decodeUnknownSync(
	Schema.Struct({
		value: Schema.RedactedFromValue(Schema.NonEmptyString),
	}),
);

export const requestActionsOidcToken = Effect.fn('GitHub.requestActionsOidcToken')(function* (
	audience: string,
	options: Transport = {},
) {
	const requestUrl = yield* Config.Redacted('ACTIONS_ID_TOKEN_REQUEST_URL').pipe(
		Effect.mapError(invalidConfiguration),
	);
	const bearer = yield* Config.Redacted('ACTIONS_ID_TOKEN_REQUEST_TOKEN').pipe(
		Effect.mapError(invalidConfiguration),
	);
	const url = yield* Effect.try({
		try: () => new URL(Redacted.value(requestUrl)),
		catch: invalidConfiguration,
	});
	if (
		!audience.trim() ||
		!Redacted.value(bearer).trim() ||
		url.protocol !== 'https:' ||
		url.username ||
		url.password ||
		url.port ||
		url.hash ||
		!url.hostname.endsWith('.actions.githubusercontent.com')
	)
		return yield* invalidConfiguration();
	url.searchParams.set('audience', audience);
	return yield* Effect.tryPromise({
		try: async (signal) => {
			const response = await (options.fetch ?? fetch)(url.href, {
				signal,
				redirect: 'error',
				headers: { authorization: `Bearer ${Redacted.value(bearer)}`, accept: 'application/json' },
			});
			if (!response.ok) throw Error();
			return requestTokenResponse(await response.json()).value;
		},
		catch: () => new ActionsOidcError({ reason: 'TokenRequestFailed' }),
	});
});

export interface ActionsOidcIdentityVerifierOptions extends Transport {
	readonly audience: string;
}

export interface ActionsOidcIdentity {
	readonly claims: ActionsOidcClaims;
	/** Original signed values, including additional and repository property claims. */
	readonly signedClaims: SignedOidcClaims;
}

export interface ActionsOidcVerifierOptions extends ActionsOidcIdentityVerifierOptions {
	readonly repository: string;
	readonly repositoryId?: string;
	readonly ref?: string;
	readonly workflowRef?: string;
}

const decodeIdentityClaims = decodeOidcClaims(ActionsOidcClaims);
const decodeRepositoryClaims = decodeOidcClaims(RepositoryBoundActionsOidcClaims);

function repositoryVerificationFailure(error: OidcVerificationError) {
	switch (error.reason) {
		case 'JwksUnavailable':
		case 'MalformedJwks':
		case 'AmbiguousKey':
		case 'UnsuitableKey':
		case 'KeyResolutionFailed':
			return new ActionsOidcError({ reason: 'KeyRequestFailed' });
		case 'UnknownKey':
		case 'ClaimMismatch':
			return new ActionsOidcError({ reason: error.reason });
		default:
			return new ActionsOidcError({ reason: 'InvalidToken' });
	}
}

const actionsOidcVerification = /* @__PURE__ */ Effect.fnUntraced(function* (
	options: ActionsOidcIdentityVerifierOptions,
) {
	if (!options.audience.trim()) return yield* new OidcVerificationError({ reason: 'InvalidConfiguration' });
	const clock = yield* Clock.Clock;
	// Both Actions helpers use the signed validity times and zero clock tolerance.
	return makeRs256OidcVerifier(`${issuer}/.well-known/jwks`, options.fetch, clock, {
		issuer,
		audience: options.audience,
	});
});

/** Verifies the pinned Actions issuer and audience. Apply the caller's trust policy to the result. */
export const makeActionsOidcIdentityVerifier = /* @__PURE__ */ Effect.fn(
	'GitHub.makeActionsOidcIdentityVerifier',
)(function* (options: ActionsOidcIdentityVerifierOptions) {
	const verify = yield* actionsOidcVerification(options);
	return Effect.fn('GitHub.verifyActionsOidcIdentity')(function* (
		token: Secret,
	): Effect.fn.Return<ActionsOidcIdentity, OidcVerificationError> {
		const { claims: signedClaims } = yield* verify(oidcTokenValue(token));
		const claims = yield* decodeIdentityClaims(signedClaims);
		return { claims, signedClaims };
	});
});

export const makeActionsOidcVerifier = /* @__PURE__ */ Effect.fn('GitHub.makeActionsOidcVerifier')(function* (
	options: ActionsOidcVerifierOptions,
) {
	if (!options.repository.trim()) return yield* invalidConfiguration();
	const verify = yield* actionsOidcVerification(options).pipe(Effect.mapError(invalidConfiguration));
	return Effect.fn('GitHub.verifyActionsOidcToken')(function* (token: Secret) {
		const claims = yield* verify(oidcTokenValue(token)).pipe(
			Effect.flatMap((verified) => decodeRepositoryClaims(verified.claims)),
			Effect.mapError(repositoryVerificationFailure),
		);
		if (
			claims.repository !== options.repository ||
			(options.repositoryId !== undefined && claims.repository_id !== options.repositoryId) ||
			(options.ref !== undefined && claims.ref !== options.ref) ||
			(options.workflowRef !== undefined && claims.workflow_ref !== options.workflowRef)
		)
			return yield* new ActionsOidcError({ reason: 'ClaimMismatch' });
		return claims;
	});
});
