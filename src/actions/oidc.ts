import { Clock, Config, Data, Effect, Redacted, Result, Schema, Semaphore } from 'effect';
import { Base64Url } from 'effect/encoding';
import type { GitHubOptions, Secret } from '../index.ts';

const issuer = 'https://token.actions.githubusercontent.com';
const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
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

const decodeKeys = Schema.decodeUnknownSync(
	Schema.Struct({
		keys: Schema.Array(
			Schema.Struct({
				kty: Schema.Literal('RSA'),
				kid: Schema.NonEmptyString,
				alg: Schema.optional(Schema.Literal('RS256')),
				use: Schema.optional(Schema.Literal('sig')),
				n: Schema.NonEmptyString,
				e: Schema.NonEmptyString,
			}),
		).check(Schema.isMinLength(1), Schema.isMaxLength(32)),
	}),
);

const fetchKeys = (transport: Transport) =>
	Effect.tryPromise({
		try: async (signal) => {
			const response = await (transport.fetch ?? fetch)(`${issuer}/.well-known/jwks`, {
				signal,
				redirect: 'error',
			});
			if (!response.ok) throw Error();
			const { keys } = decodeKeys(await response.json());
			const signingKeys = new Map<string, CryptoKey>();
			for (const { kid, kty, n, e } of keys) {
				if (signingKeys.has(kid) || Result.getOrThrow(Base64Url.decode(n)).length < 256) throw Error();
				signingKeys.set(
					kid,
					await crypto.subtle.importKey('jwk', { kty, n, e }, algorithm, false, ['verify']),
				);
			}
			return signingKeys;
		},
		catch: () => new ActionsOidcError({ reason: 'KeyRequestFailed' }),
	});

function decodeSegment(encoded: string) {
	const bytes = Result.getOrThrow(Base64Url.decode(encoded));
	if (!bytes.length || Base64Url.encode(bytes) !== encoded) throw Error();
	return new Uint8Array(bytes);
}

const decodeHeader = Schema.decodeSync(Schema.fromJsonString(Header));
const decodeClaims = Schema.decodeSync(Schema.fromJsonString(Claims));
const utf8 = new TextDecoder('utf-8', { fatal: true });

function parseToken(token: Secret) {
	const jwt = typeof token === 'string' ? token : Redacted.value(token);
	if (jwt.length > 32768) throw Error();
	const segments = jwt.split('.');
	if (segments.length !== 3) throw Error();
	const [header, payload, signature] = segments;
	return {
		kid: decodeHeader(utf8.decode(decodeSegment(header))).kid,
		claims: decodeClaims(utf8.decode(decodeSegment(payload))),
		signature: decodeSegment(signature),
		input: new TextEncoder().encode(`${header}.${payload}`),
	};
}

export const makeActionsOidcVerifier = Effect.fn('GitHub.makeActionsOidcVerifier')(function* (
	options: ActionsOidcVerifierOptions,
) {
	if (!options.audience.trim() || !options.repository.trim()) return yield* invalidConfiguration();
	const lock = yield* Semaphore.make(1);
	let keys = new Map<string, CryptoKey>();
	let expiresAt = 0;
	let nextMissRefresh = 0;
	const getKey = Effect.fnUntraced(function* (kid: string) {
		const now = yield* Clock.currentTimeMillis;
		const expired = now >= expiresAt;
		if (expired || (!keys.has(kid) && now >= nextMissRefresh)) {
			// Allow one early refresh for a rotated key, then throttle arbitrary key IDs.
			if (!expired) nextMissRefresh = now + 30_000;
			keys = yield* fetchKeys(options);
			expiresAt = now + 300_000;
		}
		const key = keys.get(kid);
		if (!key) return yield* new ActionsOidcError({ reason: 'UnknownKey' });
		return key;
	});
	return Effect.fn('GitHub.verifyActionsOidcToken')(function* (token: Secret) {
		const { kid, claims, signature, input } = yield* Effect.try({
			try: () => parseToken(token),
			catch: invalidToken,
		});
		const key = yield* lock.withPermit(getKey(kid));
		const valid = yield* Effect.tryPromise({
			try: () => crypto.subtle.verify(algorithm, key, signature, input),
			catch: invalidToken,
		});
		if (!valid) return yield* invalidToken();
		const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
		if (
			claims.exp <= now ||
			claims.iat > now ||
			claims.nbf > now ||
			claims.aud !== options.audience ||
			claims.repository !== options.repository ||
			(options.repositoryId !== undefined && claims.repository_id !== options.repositoryId) ||
			(options.ref !== undefined && claims.ref !== options.ref) ||
			(options.workflowRef !== undefined && claims.workflow_ref !== options.workflowRef)
		)
			return yield* new ActionsOidcError({ reason: 'ClaimMismatch' });
		return claims;
	});
});
