import { Clock, Config, Data, Effect, Redacted, Schema } from 'effect';
import type { OidcVerificationError } from '../credentials/oidc.ts';
import {
	decodeOidcClaims,
	makeRs256OidcVerifier,
	OidcMetadata,
	oidcTokenValue,
} from '../credentials/oidc.ts';
import type { GitHubOptions, Secret } from '../index.ts';

const issuer = 'https://token.actions.githubusercontent.com';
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

const Claims = Schema.Struct({
	...OidcMetadata.fields,
	iss: Schema.Literal(issuer),
	// The Actions contract uses integer NumericDates.
	iat: Schema.Int,
	nbf: Schema.Int,
	exp: Schema.Int,
	repository: Schema.NonEmptyString,
	repository_id: Schema.NonEmptyString,
	repository_owner_id: Schema.NonEmptyString,
	ref: Schema.NonEmptyString,
	sha: Schema.NonEmptyString,
	run_id: Schema.NonEmptyString,
	run_attempt: Schema.NonEmptyString,
	workflow_ref: Schema.NonEmptyString,
	workflow_sha: Schema.NonEmptyString,
	event_name: Schema.NonEmptyString,
	job_workflow_ref: Schema.optional(Schema.NonEmptyString),
	job_workflow_sha: Schema.optional(Schema.NonEmptyString),
	environment: Schema.optional(Schema.NonEmptyString),
});
export type ActionsOidcClaims = typeof Claims.Type;
export interface ActionsOidcVerifierOptions extends Transport {
	readonly audience: string;
	readonly repository: string;
	readonly repositoryId?: string;
	readonly ref?: string;
	readonly workflowRef?: string;
}

const decodeClaims = decodeOidcClaims(Claims);

function actionsVerificationFailure(error: OidcVerificationError) {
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

export const makeActionsOidcVerifier = Effect.fn('GitHub.makeActionsOidcVerifier')(function* (
	options: ActionsOidcVerifierOptions,
) {
	if (!options.audience.trim() || !options.repository.trim()) return yield* invalidConfiguration();
	const clock = yield* Clock.Clock;
	// Preserve the Actions freshness policy using the signed times and zero clock tolerance.
	const verify = makeRs256OidcVerifier(`${issuer}/.well-known/jwks`, options.fetch, clock, {
		issuer,
		audience: options.audience,
	});
	return Effect.fn('GitHub.verifyActionsOidcToken')(function* (token: Secret) {
		const claims = yield* verify(oidcTokenValue(token)).pipe(
			Effect.flatMap((verified) => decodeClaims(verified.claims)),
			Effect.mapError(actionsVerificationFailure),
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
