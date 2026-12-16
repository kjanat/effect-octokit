import { Clock, Config, Data, Effect, Redacted, Schema } from 'effect';
import { makeIssuerJwtVerifier } from '../credentials/oidc.ts';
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
const invalidToken = () => new ActionsOidcError({ reason: 'InvalidToken' });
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
	iss: Schema.Literal(issuer),
	sub: Schema.NonEmptyString,
	aud: Schema.NonEmptyString,
	iat: Schema.Int,
	nbf: Schema.Int,
	exp: Schema.Int,
	jti: Schema.NonEmptyString,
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

const decodeClaims = Schema.decodeUnknownEffect(Claims);

export const makeActionsOidcVerifier = Effect.fn('GitHub.makeActionsOidcVerifier')(function* (
	options: ActionsOidcVerifierOptions,
) {
	if (!options.audience.trim() || !options.repository.trim()) return yield* invalidConfiguration();
	const clock = yield* Clock.Clock;
	const verify = makeIssuerJwtVerifier(`${issuer}/.well-known/jwks`, options.fetch, clock, {
		issuer,
		audience: options.audience,
	});
	return Effect.fn('GitHub.verifyActionsOidcToken')(function* (token: Secret) {
		const verified = yield* verify(typeof token === 'string' ? token : Redacted.value(token)).pipe(
			Effect.mapError((reason) => new ActionsOidcError({ reason })),
		);
		const claims = yield* decodeClaims(verified).pipe(Effect.mapError(invalidToken));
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
