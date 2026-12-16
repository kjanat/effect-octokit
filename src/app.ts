import { Cache, Clock, DateTime, Effect, Exit, Layer, Schema, Stream } from 'effect';
import { validateInstallationTokenGrant } from './credentials/installation-token-grant.ts';
import type { InstallationTokenArguments } from './credentials/installation-token-request.ts';
import { prepareInstallationRequest } from './credentials/installation-token-request.ts';
import { installationTokenStorage } from './credentials/installation-token-store.ts';
import type { AppCredentials } from './credentials/jwt.ts';
import { appJwt, importAppPrivateKey } from './credentials/jwt.ts';
import type { GitHubClient, GitHubOptions, Secret } from './index.ts';
import { GitHub, GitHubError, makeGitHub } from './index.ts';

export type { InstallationTokenGrantErrorReason } from './credentials/installation-token-grant.ts';
export { InstallationTokenGrantError } from './credentials/installation-token-grant.ts';
export type {
	InstallationScope,
	InstallationTokenRequest,
	StrictInstallationTokenRequest,
} from './credentials/installation-token-request.ts';
export type { StoredInstallationToken } from './credentials/installation-token-store.ts';
export { InstallationTokenStore } from './credentials/installation-token-store.ts';
export type { AppCredentials };
export { appJwt, importAppPrivateKey };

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
	const client = yield* makeGitHub({ ...options.clientOptions, token: jwt });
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
			const token = yield* storage.read(sharedKey);
			if (token) return { token, ttl: 0 };
		}
		const { data } = yield* client.raw('POST /app/installations/{installation_id}/access_tokens', {
			installation_id: id,
			data: request.toScope(),
		});
		const parsed = yield* decodeToken(data).pipe(
			Effect.mapError(() => new GitHubError({ message: 'Invalid GitHub installation token' })),
		);
		if (strict) yield* validateInstallationTokenGrant(data, strict);
		const now = yield* Clock.currentTimeMillis;
		const remaining = DateTime.toEpochMillis(parsed.expires_at) - now;
		if (remaining <= 0)
			return yield* new GitHubError({ message: 'GitHub returned an expired installation token' });
		const ttl = Math.max(0, remaining - 60_000);
		if (storage && sharedKey && ttl > 0) {
			// A Promise-backed write can outlive cancellation and undo a later invalidation.
			yield* Effect.uninterruptible(storage.write(sharedKey, parsed.token, now + Math.min(ttl, 59 * 60_000)));
		}
		return { token: parsed.token, ttl: storage ? 0 : ttl };
	});
	const tokens = yield* Cache.makeWith(
		(request: Request) => (storage ? storage.exclusive(request.key, lookup(request)) : lookup(request)),
		{
			// Shared entries expire on completion. Coalesce all pending requests within this App.
			capacity: storage ? Number.POSITIVE_INFINITY : 1000,
			timeToLive: (result) => (Exit.isSuccess(result) ? result.value.ttl : 0),
		},
	);
	const installationToken = (...input: InstallationTokenArguments) =>
		Effect.flatMap(prepareInstallationRequest(...input), (request) =>
			Cache.get(tokens, request).pipe(Effect.map((entry) => entry.token)),
		);
	const invalidateInstallationToken = Effect.fnUntraced(function* (...input: InstallationTokenArguments) {
		const request = yield* prepareInstallationRequest(...input);
		if (storage) {
			yield* storage.exclusive(request.key, Effect.flatMap(storage.storageKey(request.key), storage.remove));
		}
		yield* Cache.invalidate(tokens, request);
	});
	const installation = (...input: InstallationTokenArguments) =>
		makeGitHub({ ...options.clientOptions, token: installationToken(...input) });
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
