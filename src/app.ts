import { Cache, Clock, DateTime, Effect, Exit, Layer, Schema, Stream } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';
import {
	InstallationTokenGrantError,
	validateInstallationTokenGrant,
} from './credentials/installation-token-grant.ts';
import type { InstallationTokenArguments } from './credentials/installation-token-request.ts';
import { prepareInstallationRequest } from './credentials/installation-token-request.ts';
import { installationTokenStorage } from './credentials/installation-token-store.ts';
import type { AppCredentials } from './credentials/jwt.ts';
import { appJwt, importAppPrivateKey } from './credentials/jwt.ts';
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

function strictAuthentication(
	options: AppOptions['clientOptions'],
	credential: Effect.Effect<{ token: Secret; expiresAt?: number }, GitHubError>,
	mint = false,
): Authorize {
	return Effect.fnUntraced(function* (request, queue) {
		if (request.headers.authorization !== undefined)
			return yield* new InstallationTokenGrantError('AuthorizationOverride');
		for (let attempt = 0; attempt < 2; attempt++) {
			const { token, expiresAt } = yield* credential;
			const signed = HttpClientRequest.bearerToken(request, token);
			const outgoing = options?.beforeRequest
				? yield* strictHook(signed, options.beforeRequest, mint)
				: signed;
			const ready = yield* queue(outgoing);
			if (expiresAt === undefined || (yield* Clock.currentTimeMillis) < expiresAt) return ready;
		}
		return yield* new GitHubError({ message: 'GitHub installation token expired before dispatch' });
	});
}

const strictHook = Effect.fnUntraced(function* (
	signed: HttpClientRequest.HttpClientRequest,
	hook: NonNullable<GitHubOptions['beforeRequest']>,
	mint: boolean,
) {
	const authorization = signed.headers.authorization;
	// A mint hook can decorate headers without receiving the mutable scope bytes.
	const view = mint ? HttpClientRequest.make('POST')(signed.url, { headers: { ...signed.headers } }) : signed;
	const outgoing = yield* hook(view);
	if (outgoing.headers.authorization !== authorization)
		return yield* new InstallationTokenGrantError('AuthorizationOverride');
	if (!mint) return outgoing;
	if (
		outgoing.method !== signed.method ||
		outgoing.url !== signed.url ||
		outgoing.urlParams.params.length ||
		outgoing.hash._tag !== 'None' ||
		outgoing.body._tag !== 'Empty'
	)
		return yield* new GitHubError({ message: 'Strict installation mint hooks may only set headers' });
	return HttpClientRequest.setBody(
		HttpClientRequest.make('POST')(signed.url, { headers: { ...signed.headers, ...outgoing.headers } }),
		signed.body,
	);
});

// Build a separate response so even native response access cannot expose the grant or JWT.
function strictMintObserver(observe: GitHubOptions['afterResponse']): GitHubOptions['afterResponse'] {
	if (!observe) return;
	return ({ request, status, headers }) => {
		const requestId = headers['x-github-request-id'];
		const metadata = new Response(null, {
			status,
			headers: requestId === undefined ? undefined : { 'x-github-request-id': requestId },
		});
		return observe(HttpClientResponse.fromWeb(HttpClientRequest.make('POST')(request.url), metadata));
	};
}

export const makeApp = Effect.fn('GitHub.makeApp')(function* (options: AppOptions) {
	const jwt =
		'jwt' in options
			? options.jwt
			: Cache.get(
					yield* Cache.makeWith(() => appJwt(options), {
						capacity: 1,
						timeToLive: (result) => (Exit.isSuccess(result) ? '8 minutes' : 0),
					}),
					'jwt',
				);
	const createAppClient = yield* makeClientFactory(options.clientOptions);
	const client = createAppClient({ token: jwt });
	const strictMinter = createAppClient(
		{ afterResponse: strictMintObserver(options.clientOptions?.afterResponse) },
		strictAuthentication(
			options.clientOptions,
			Effect.map(jwt, (token) => ({ token })),
			true,
		),
	);
	const overridesIdentity =
		options.clientOptions?.httpClient ||
		options.clientOptions?.beforeRequest ||
		Object.keys(options.clientOptions?.headers ?? {}).some((name) => name.toLowerCase() === 'authorization');
	const storage = yield* installationTokenStorage(
		client.baseUrl,
		overridesIdentity ? undefined : options.appId,
	);
	type Request = Effect.Success<ReturnType<typeof prepareInstallationRequest>>;
	const lookup = Effect.fnUntraced(function* (request: Request) {
		const {
			key,
			data: { id, strict },
		} = request;
		const sharedKey = yield* storage ? storage.storageKey(key) : Effect.undefined;
		if (storage && sharedKey) {
			const record = yield* storage.read(sharedKey);
			if (record) return { ...record, ttl: 0 };
		}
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
		const now = yield* Clock.currentTimeMillis;
		const ttl = Math.max(0, expiresAt - now - 60_000);
		if (storage && sharedKey && ttl > 0) {
			// A Promise-backed write can outlive cancellation and undo a later invalidation.
			yield* Effect.uninterruptible(storage.write(sharedKey, parsed.token, now + Math.min(ttl, 59 * 60_000)));
		}
		// The write may have consumed the entire lifetime, including the refresh margin.
		if (expiresAt <= (yield* Clock.currentTimeMillis))
			return yield* new GitHubError({ message: 'GitHub returned an expired installation token' });
		return { token: parsed.token, expiresAt, ttl: storage ? 0 : ttl };
	});
	const tokens = yield* Cache.makeWith(
		(request: Request) => (storage ? storage.exclusive(request.key, lookup(request)) : lookup(request)),
		{
			// Shared entries expire on completion. Coalesce all pending requests within this App.
			capacity: storage ? Number.POSITIVE_INFINITY : 1000,
			timeToLive: (result) => (Exit.isSuccess(result) ? result.value.ttl : 0),
		},
	);
	const tokenFor = (request: Request) => Cache.get(tokens, request).pipe(Effect.map((entry) => entry.token));
	const installationToken = (...input: InstallationTokenArguments) =>
		Effect.flatMap(prepareInstallationRequest(...input), tokenFor);
	const invalidate = Effect.fnUntraced(function* (request: Request) {
		if (storage) {
			yield* storage.exclusive(request.key, Effect.flatMap(storage.storageKey(request.key), storage.remove));
		}
		yield* Cache.invalidate(tokens, request);
	});
	const invalidateInstallationToken = (...input: InstallationTokenArguments) =>
		Effect.flatMap(prepareInstallationRequest(...input), invalidate);
	const installation = (...input: InstallationTokenArguments) =>
		Effect.flatMap(prepareInstallationRequest(...input), (request) => {
			return Effect.map(makeClientFactory(options.clientOptions), (create) =>
				request.data.strict
					? create(undefined, strictAuthentication(options.clientOptions, Cache.get(tokens, request)))
					: create({ token: tokenFor(request) }),
			);
		});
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
