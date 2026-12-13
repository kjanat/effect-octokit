import type { Scope } from 'effect';
import { Effect, Fiber, Redacted, Schema } from 'effect';
import type { GitHubClient, GitHubError, Secret } from './index.ts';
import { makeGitHub } from './index.ts';
import type { DeviceOptions } from './oauth/device.ts';
import type { OAuthGrant } from './oauth/transport.ts';
import { decode, exchange, OAuthError, reveal, send, webBase } from './oauth/transport.ts';

export * from './oauth/device.ts';
export type { OAuthGrant, OAuthTransport } from './oauth/transport.ts';
export { OAuthError };
export type OAuthOptions = DeviceOptions & { readonly clientSecret: Secret };
export interface AuthorizationOptions {
	readonly redirectUri?: string;
	readonly login?: string;
	readonly state?: string;
	readonly allowSignup?: boolean;
}
export interface AuthorizationCode {
	readonly code: string;
	readonly redirectUri?: string;
	readonly verifier?: Secret;
}
export interface TokenScope {
	readonly target?: string;
	readonly target_id?: number;
	readonly repositories?: readonly string[];
	readonly repository_ids?: readonly number[];
	readonly permissions?: Readonly<Record<string, string>>;
}
export type OAuthEvent =
	| {
			readonly name: 'token.created' | 'token.refreshed' | 'token.reset' | 'token.scoped';
			readonly grant: OAuthGrant;
	  }
	| { readonly name: 'token.deleted' | 'authorization.deleted'; readonly token: Redacted.Redacted<string> };

export interface OAuthApp {
	authorizationUrl(
		options?: AuthorizationOptions,
	): Effect.Effect<{ url: string; state: string; verifier: Redacted.Redacted<string> }, OAuthError>;
	exchangeCode(options: AuthorizationCode): Effect.Effect<OAuthGrant, OAuthError>;
	refreshToken(refreshToken: Secret): Effect.Effect<OAuthGrant, OAuthError>;
	checkToken(token: Secret): Effect.Effect<OAuthGrant, OAuthError>;
	resetToken(token: Secret): Effect.Effect<OAuthGrant, OAuthError>;
	scopeToken(token: Secret, scope: TokenScope): Effect.Effect<OAuthGrant, OAuthError>;
	deleteToken(token: Secret): Effect.Effect<void, OAuthError>;
	deleteAuthorization(token: Secret): Effect.Effect<void, OAuthError>;
	userClient(token: Secret): Effect.Effect<GitHubClient, GitHubError>;
	on<N extends OAuthEvent['name'], E, R>(
		name: N,
		listener: (event: OAuthEvent & { readonly name: N }) => Effect.Effect<unknown, E, R>,
	): Effect.Effect<void, never, R | Scope.Scope>;
}

const base64Url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');
const nonce = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));
export const authorizationUrl = (options: DeviceOptions, input: AuthorizationOptions = {}) =>
	Effect.tryPromise({
		try: async () => {
			const state = input.state ?? nonce();
			const verifier = nonce();
			const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
			const url = new URL(`${webBase(options)}/login/oauth/authorize`);
			url.searchParams.set('client_id', options.clientId);
			url.searchParams.set('state', state);
			url.searchParams.set('code_challenge', base64Url(new Uint8Array(digest)));
			url.searchParams.set('code_challenge_method', 'S256');
			if (input.login) url.searchParams.set('login', input.login);
			if (input.redirectUri) url.searchParams.set('redirect_uri', input.redirectUri);
			if (input.allowSignup !== undefined) url.searchParams.set('allow_signup', String(input.allowSignup));
			if (options.scopes?.length) url.searchParams.set('scope', options.scopes.join(' '));
			return { url: url.href, state, verifier: Redacted.make(verifier) };
		},
		catch: () => new OAuthError({ code: 'authorization_url_failed' }),
	});

const decodeToken = decode(
	Schema.Struct({
		token: Schema.optional(Schema.String),
		scopes: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
	}),
);

function matchesEvent<N extends OAuthEvent['name']>(
	event: OAuthEvent,
	name: N,
): event is OAuthEvent & { readonly name: N } {
	return event.name === name;
}
type Listener = (event: OAuthEvent) => Effect.Effect<unknown, OAuthError>;
export function makeOAuthApp(options: OAuthOptions): Effect.Effect<OAuthApp> {
	return Effect.sync(() => {
		const listeners = new Set<Listener>();
		const emit = (event: OAuthEvent) =>
			Effect.forEach(listeners, (listener) => listener(event), { discard: true });
		const access = (data: object) =>
			exchange(options, { ...data, client_secret: reveal(options.clientSecret) });
		const manage = (
			method: 'POST' | 'PATCH' | 'DELETE',
			token: Secret,
			endpoint: string,
			scope?: TokenScope,
		) =>
			send(
				options,
				`/applications/${encodeURIComponent(options.clientId)}/${endpoint}`,
				{ ...scope, access_token: reveal(token) },
				method,
				options.clientSecret,
			);
		const readToken = Effect.fnUntraced(function* (
			method: 'POST' | 'PATCH',
			token: Secret,
			scope?: TokenScope,
		) {
			const body = yield* manage(method, token, scope ? 'token/scoped' : 'token', scope).pipe(
				Effect.flatMap(decodeToken),
			);
			if (!body.token && (method === 'PATCH' || scope))
				return yield* new OAuthError({ code: 'invalid_response' });
			return {
				token: Redacted.make(body.token || reveal(token)),
				tokenType: 'bearer',
				scopes: body.scopes ?? [],
			};
		});
		const app: OAuthApp = {
			authorizationUrl: (input) => authorizationUrl(options, input),
			exchangeCode: ({ code, redirectUri, verifier }) =>
				access({ code, redirect_uri: redirectUri, code_verifier: verifier && reveal(verifier) }).pipe(
					Effect.tap((grant) => emit({ name: 'token.created', grant })),
				),
			refreshToken: (token) =>
				access({ grant_type: 'refresh_token', refresh_token: reveal(token) }).pipe(
					Effect.tap((grant) => emit({ name: 'token.refreshed', grant })),
				),
			checkToken: (token) => readToken('POST', token),
			resetToken: (token) =>
				readToken('PATCH', token).pipe(Effect.tap((grant) => emit({ name: 'token.reset', grant }))),
			scopeToken: (token, scope) =>
				readToken('POST', token, scope).pipe(Effect.tap((grant) => emit({ name: 'token.scoped', grant }))),
			deleteToken: (token) =>
				manage('DELETE', token, 'token').pipe(
					Effect.andThen(emit({ name: 'token.deleted', token: Redacted.make(reveal(token)) })),
				),
			deleteAuthorization: (token) =>
				manage('DELETE', token, 'grant').pipe(
					Effect.andThen(emit({ name: 'authorization.deleted', token: Redacted.make(reveal(token)) })),
				),
			userClient: (token) =>
				makeGitHub({ auth: token, baseUrl: options.baseUrl, httpClient: options.httpClient }),
			on: <N extends OAuthEvent['name'], E, R>(
				name: N,
				handler: (event: OAuthEvent & { readonly name: N }) => Effect.Effect<unknown, E, R>,
			) =>
				Effect.gen(function* () {
					const context = yield* Effect.context<R>();
					const scope = yield* Effect.scope;
					const listener: Listener = (event) =>
						matchesEvent(event, name)
							? handler(event).pipe(
									Effect.provideContext(context),
									Effect.mapError(() => new OAuthError({ code: 'listener_failed' })),
									Effect.forkIn(scope),
									Effect.flatMap(Fiber.join),
								)
							: Effect.void;
					yield* Effect.acquireRelease(
						Effect.sync(() => listeners.add(listener)),
						() => Effect.sync(() => listeners.delete(listener)),
					);
				}),
		};
		return app;
	});
}

export interface OAuthWebOptions<E, R> {
	readonly redirectUri: string;
	readonly pathPrefix?: string;
	readonly onSuccess: (grant: OAuthGrant) => Effect.Effect<Response, E, R>;
}
export function makeOAuthWebHandler<E, R>(app: OAuthApp, options: OAuthWebOptions<E, R>) {
	const prefix = (options.pathPrefix ?? '/oauth').replace(/\/$/, '');
	const cookie = '__Host-github-oauth';
	const attributes = '; Path=/; HttpOnly; Secure; SameSite=Lax';
	return Effect.fn('GitHub.OAuth.handle')(function* (request: Request) {
		const url = new URL(request.url);
		if (request.method !== 'GET') return undefined;
		if (url.pathname === `${prefix}/login`) {
			const login = yield* app.authorizationUrl({ redirectUri: options.redirectUri });
			return new Response(null, {
				status: 302,
				headers: {
					location: login.url,
					'set-cookie': `${cookie}=${login.state}.${reveal(login.verifier)}; Max-Age=600${attributes}`,
					'cache-control': 'no-store',
				},
			});
		}
		if (url.pathname !== `${prefix}/callback`) return undefined;
		const session = request.headers
			.get('cookie')
			?.split(/;\s*/)
			.find((value) => value.startsWith(`${cookie}=`))
			?.slice(cookie.length + 1);
		const [state, verifier] = session?.split('.') ?? [];
		const code = url.searchParams.get('code');
		if (!state || !verifier || state !== url.searchParams.get('state') || !code)
			return new Response('Invalid OAuth callback', { status: 400 });
		const grant = yield* app.exchangeCode({ code, redirectUri: options.redirectUri, verifier });
		const response = yield* options.onSuccess(grant);
		const headers = new Headers(response.headers);
		headers.append('set-cookie', `${cookie}=; Max-Age=0${attributes}`);
		headers.set('cache-control', 'no-store');
		return new Response(response.body, { status: response.status, headers });
	});
}
