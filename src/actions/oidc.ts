import { Clock, Config, Data, Effect, Redacted, Schema } from 'effect';
import type { VerifyJwtErrorCode } from 'micro509/jose';
import type { GitHubOptions, Secret } from '../index.ts';

const issuer = 'https://token.actions.githubusercontent.com';
type Transport = Pick<GitHubOptions, 'fetch'>;

export class ActionsOidcError extends Data.TaggedError('ActionsOidcError')<{
	readonly reason:
		| 'InvalidConfiguration'
		| 'MissingDependency'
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

const Header = Schema.Struct({
	alg: Schema.Literal('RS256'),
	typ: Schema.optional(Schema.Literal('JWT')),
	kid: Schema.NonEmptyString,
	crit: Schema.optional(Schema.Never),
	b64: Schema.optional(Schema.Never),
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
const validHeader = Schema.is(Header);

function verificationFailure(code: VerifyJwtErrorCode) {
	switch (code) {
		case 'jwks_unavailable':
		case 'jwks_malformed':
		case 'key_resolution_failed':
		case 'key_unsuitable':
		case 'ambiguous_key':
			return new ActionsOidcError({ reason: 'KeyRequestFailed' });
		case 'key_not_found':
			return new ActionsOidcError({ reason: 'UnknownKey' });
		case 'expired':
		case 'not_yet_valid':
		case 'issued_in_future':
		case 'audience_mismatch':
			return new ActionsOidcError({ reason: 'ClaimMismatch' });
		default:
			return invalidToken();
	}
}

export const makeActionsOidcVerifier = Effect.fn('GitHub.makeActionsOidcVerifier')(function* (
	options: ActionsOidcVerifierOptions,
) {
	if (!options.audience.trim() || !options.repository.trim()) return yield* invalidConfiguration();
	const jose = yield* Effect.promise(() => import('micro509/jose').catch(() => undefined));
	if (!jose) return yield* new ActionsOidcError({ reason: 'MissingDependency' });
	const clock = yield* Clock.Clock;
	const key = jose.createRemoteJwksKeyResolver({
		url: `${issuer}/.well-known/jwks`,
		transport: options.fetch,
		now: () => clock.currentTimeMillisUnsafe(),
		defaultTtlMs: 300_000,
		maxTtlMs: 300_000,
		cooldownMs: 30_000,
	});
	return Effect.fn('GitHub.verifyActionsOidcToken')(function* (token: Secret) {
		const verified = yield* Effect.tryPromise({
			try: (signal) =>
				jose.verifyJwt(typeof token === 'string' ? token : Redacted.value(token), {
					algorithms: ['RS256'],
					key,
					// GitHub may omit typ. Header requires exactly JWT when present.
					tokenType: { unchecked: true },
					claims: {
						issuer,
						audience: options.audience,
						now: () => new Date(clock.currentTimeMillisUnsafe()),
					},
					signal,
				}),
			catch: invalidToken,
		});
		if (!verified.ok) return yield* verificationFailure(verified.code);
		if (!validHeader(verified.value.header.members)) return yield* invalidToken();
		const claims = yield* decodeClaims(verified.value.claims).pipe(Effect.mapError(invalidToken));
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
