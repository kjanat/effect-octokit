import { Data, Effect, Option, Redacted, Schema } from 'effect';
import { FetchHttpClient, HttpClient, HttpClientRequest } from 'effect/http';
import type { Secret } from '../index.ts';

export class OAuthError extends Data.TaggedError('OAuthError')<{
	readonly code: string;
	readonly status?: number;
	readonly interval?: number;
}> {}

export interface OAuthTransport {
	readonly clientId: string;
	readonly baseUrl?: string;
	readonly webBaseUrl?: string;
	readonly httpClient?: HttpClient.HttpClient;
}

export const reveal = (secret: Secret) => (typeof secret === 'string' ? secret : Redacted.value(secret));
export const webBase = (options: OAuthTransport) =>
	(
		options.webBaseUrl ??
		(options.baseUrl && !/^https:\/\/api\.github\.com\/?$/.test(options.baseUrl)
			? options.baseUrl.replace(/\/api\/v3\/?$/, '')
			: 'https://github.com')
	).replace(/\/$/, '');

const failure = Schema.decodeUnknownOption(
	Schema.Struct({
		error: Schema.NonEmptyString,
		interval: Schema.optional(Schema.Int.check(Schema.isGreaterThan(0))),
	}),
);
export const decode =
	<A>(schema: Schema.Decoder<A>) =>
	(value: unknown) =>
		Schema.decodeUnknownEffect(schema)(value).pipe(
			Effect.mapError(() => new OAuthError({ code: 'invalid_response' })),
		);

export const send = Effect.fn('GitHub.OAuth.send')(function* (
	options: OAuthTransport,
	path: string,
	data: object,
	method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
	clientSecret?: Secret,
) {
	const base =
		clientSecret === undefined
			? webBase(options)
			: (options.baseUrl ?? 'https://api.github.com').replace(/\/$/, '');
	const headers: Record<string, string> = { accept: 'application/json', 'user-agent': 'effect-github' };
	if (clientSecret !== undefined)
		headers.authorization = `Basic ${btoa(`${options.clientId}:${reveal(clientSecret)}`)}`;
	const request = HttpClientRequest.make(method)(base + path, { headers }).pipe(
		HttpClientRequest.bodyJsonUnsafe(data),
	);
	const client =
		options.httpClient ?? (yield* HttpClient.HttpClient.pipe(Effect.provide(FetchHttpClient.layer)));
	const response = yield* HttpClient.withScope(client)
		.execute(request)
		.pipe(
			Effect.provideService(FetchHttpClient.RequestInit, { redirect: 'error' }),
			Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
			Effect.mapError(() => new OAuthError({ code: 'transport_error' })),
		);
	const status = response.status;
	if (status === 204) return undefined;
	const body = yield* response.json.pipe(
		Effect.mapError(() => new OAuthError({ code: 'invalid_response', status })),
	);
	const error = failure(body);
	if (Option.isSome(error))
		return yield* new OAuthError({ code: error.value.error, status, interval: error.value.interval });
	if (status < 200 || status >= 300) return yield* new OAuthError({ code: 'http_error', status });
	return body;
}, Effect.scoped);

const grant = decode(
	Schema.Struct({
		access_token: Schema.NonEmptyString,
		scope: Schema.optional(Schema.String),
		token_type: Schema.optional(Schema.String),
		expires_in: Schema.optional(Schema.Int),
		refresh_token: Schema.optional(Schema.NonEmptyString),
		refresh_token_expires_in: Schema.optional(Schema.Int),
	}),
);
export interface OAuthGrant {
	readonly token: Redacted.Redacted<string>;
	readonly scopes: readonly string[];
	readonly tokenType: string;
	readonly expiresIn?: number;
	readonly refreshToken?: Redacted.Redacted<string>;
	readonly refreshTokenExpiresIn?: number;
}
export const exchange = Effect.fn('GitHub.OAuth.exchange')(function* (options: OAuthTransport, data: object) {
	const body = yield* send(options, '/login/oauth/access_token', {
		client_id: options.clientId,
		...data,
	}).pipe(Effect.flatMap(grant));
	return {
		token: Redacted.make(body.access_token),
		scopes: body.scope?.split(/[,\s]+/).filter(Boolean) ?? [],
		tokenType: body.token_type ?? 'bearer',
		expiresIn: body.expires_in,
		refreshToken: body.refresh_token ? Redacted.make(body.refresh_token) : undefined,
		refreshTokenExpiresIn: body.refresh_token_expires_in,
	} satisfies OAuthGrant;
});
