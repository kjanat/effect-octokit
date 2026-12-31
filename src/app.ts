import { Context, DateTime, Effect, Layer, Schema, Stream } from 'effect';
import { appAuthorization, strictMintObserver } from './credentials/app-authorization.ts';
import { currentOwner } from './credentials/installation-dependencies.ts';
import { installationTokenCache } from './credentials/installation-token-cache.ts';
import {
	InstallationTokenGrantError,
	validateInstallationTokenGrant,
} from './credentials/installation-token-grant.ts';
import type {
	InstallationTokenArguments,
	PreparedInstallationRequest,
} from './credentials/installation-token-request.ts';
import { prepareInstallationRequest } from './credentials/installation-token-request.ts';
import type { AppCredentials } from './credentials/jwt.ts';
import { appJwt, appJwtProvider, importAppPrivateKey } from './credentials/jwt.ts';
import type { Authorize } from './http/client.ts';
import { makeClientFactory } from './http/client.ts';
import type { GitHubClient, GitHubOptions, Secret } from './index.ts';
import { GitHub, GitHubError } from './index.ts';

export type { InstallationTokenGrantErrorReason } from './credentials/installation-token-grant.ts';
export type {
	InstallationScope,
	InstallationTokenRequest,
	StrictInstallationTokenRequest,
} from './credentials/installation-token-request.ts';
export type { StoredInstallationToken } from './credentials/installation-token-store.ts';
export { InstallationTokenStore } from './credentials/installation-token-store.ts';
export type { AppCredentials };
export { appJwt, InstallationTokenGrantError, importAppPrivateKey };

export type AppOptions = (
	AppCredentials | { readonly appId?: string | number; readonly jwt: Effect.Effect<Secret, GitHubError> }
) & {
	readonly clientOptions?: Omit<GitHubOptions, 'auth' | 'token'>;
	readonly webBaseUrl?: string;
};

const decodeWebhookInstallation = Schema.decodeUnknownEffect(
	Schema.Struct({
		installation: Schema.optional(Schema.Struct({ id: Schema.Int.check(Schema.isGreaterThan(0)) })),
	}),
);
const decodeToken = Schema.decodeUnknownEffect(
	Schema.Struct({
		token: Schema.RedactedFromValue(Schema.NonEmptyString),
		expires_at: Schema.DateTimeUtcFromString,
	}),
);

function installationPage(client: GitHubClient, webBaseUrl?: string) {
	return Effect.fn('GitHub.installationUrl')(function* (options: { state?: string; targetId?: number } = {}) {
		const { data } = yield* client.request('GET /app');
		const slug = data?.slug;
		if (!slug) return yield* new GitHubError({ message: 'GitHub App has no slug' });
		const origin =
			webBaseUrl ??
			client.baseUrl.replace('https://api.github.com', 'https://github.com').replace(/\/api\/v3$/, '');
		const url = yield* Effect.try({
			try: () => new URL(`${origin.replace(/\/$/, '')}/apps/${encodeURIComponent(slug)}/installations/new`),
			catch: () => new GitHubError({ message: 'Invalid GitHub App web URL' }),
		});
		if (options.state !== undefined) url.searchParams.set('state', options.state);
		if (options.targetId !== undefined) url.searchParams.set('target_id', String(options.targetId));
		return url.href;
	});
}

export const makeApp = Effect.fn('GitHub.makeApp')(function* (options: AppOptions) {
	// A lookup owner belongs to the calling operation, never to the App.
	const defaults = Context.omit(currentOwner)(yield* Effect.context<never>());
	const withAppContext = <A, E, R>(work: Effect.Effect<A, E, R>) =>
		Effect.updateContext(work, (caller: Context.Context<R>) => Context.merge(defaults, caller));
	const authorize = (...options: Parameters<typeof appAuthorization>): Authorize => {
		const prepare = appAuthorization(...options);
		return (...args) => withAppContext(prepare(...args));
	};

	const clientOptions = { ...options.clientOptions, headers: { ...options.clientOptions?.headers } };
	const jwt =
		'jwt' in options ? Effect.map(options.jwt, (token) => ({ token })) : yield* appJwtProvider(options);
	const createAppClient = yield* makeClientFactory(clientOptions);
	const client = createAppClient(authorize('app', jwt, clientOptions.beforeRequest));
	const strictMinter = createAppClient(authorize('strict-mint', jwt, clientOptions.beforeRequest), {
		afterResponse: strictMintObserver(clientOptions.afterResponse),
	});
	const mint = Effect.fnUntraced(function* (request: PreparedInstallationRequest) {
		const { id, strict } = request.data;
		const { data, headers } = yield* (strict ? strictMinter : client).raw(
			'POST /app/installations/{installation_id}/access_tokens',
			{
				installation_id: id,
				data: request.toScope(),
			},
		);
		const parsed = yield* decodeToken(data).pipe(
			Effect.mapError(() => new GitHubError({ message: 'Invalid GitHub installation token' })),
		);
		if (strict) yield* validateInstallationTokenGrant(data, strict, headers['x-github-request-id']);
		const expiresAt = DateTime.toEpochMillis(parsed.expires_at);
		return { token: parsed.token, expiresAt };
	});
	const tokens = yield* installationTokenCache(client.baseUrl, options.appId, clientOptions, mint);
	const installationToken = (...input: InstallationTokenArguments) =>
		prepareInstallationRequest(...input).pipe(
			Effect.flatMap(tokens.get),
			Effect.map((entry) => entry.token),
			withAppContext,
		);
	const invalidateInstallationToken = (...input: InstallationTokenArguments) =>
		prepareInstallationRequest(...input).pipe(Effect.flatMap(tokens.invalidate), withAppContext);
	const installation = (...input: InstallationTokenArguments) =>
		Effect.flatMap(prepareInstallationRequest(...input), (request) =>
			Effect.map(makeClientFactory(clientOptions), (create) =>
				create(
					authorize(
						request.data.strict ? 'strict-installation' : 'installation',
						tokens.get(request),
						clientOptions.beforeRequest,
					),
					{ token: withAppContext(Effect.map(tokens.get(request), (entry) => entry.token)) },
				),
			),
		);
	const installations = client
		.items('GET /app/installations', { per_page: 100 })
		.pipe(
			Stream.mapEffect((row) =>
				installation(row.id).pipe(Effect.map((child) => ({ installation: row, client: child }))),
			),
		);
	const repositories = (id?: number) =>
		(id === undefined
			? Stream.map(installations, (row) => row.client)
			: Stream.fromEffect(installation(id))
		).pipe(
			Stream.flatMap((child) =>
				child
					.items('GET /installation/repositories', { per_page: 100 })
					.pipe(Stream.map((repository) => ({ client: child, repository }))),
			),
		);
	return {
		client,
		installation,
		installationToken,
		invalidateInstallationToken,
		installationLayer: (...input: InstallationTokenArguments) => Layer.effect(GitHub, installation(...input)),
		installationUrl: installationPage(client, options.webBaseUrl),
		installations,
		repositories,
		clientForWebhook: Effect.fn('GitHub.clientForWebhook')(function* (event: { readonly payload: unknown }) {
			const payload = yield* decodeWebhookInstallation(event.payload).pipe(
				Effect.mapError(() => new GitHubError({ message: 'Invalid webhook installation' })),
			);
			return payload.installation ? yield* installation(payload.installation.id) : client;
		}),
	};
});

export type GitHubApp = Effect.Success<ReturnType<typeof makeApp>>;
