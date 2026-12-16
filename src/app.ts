import { Cache, Clock, DateTime, Effect, Exit, Layer, Schema, Stream } from 'effect';
import {
	InstallationScope,
	InstallationTokenGrantError,
	InstallationTokenGrantPolicy,
	validateInstallationTokenGrant,
} from './credentials/installation-token-grant.ts';
import { installationTokenStorage } from './credentials/installation-token-store.ts';
import type { AppCredentials } from './credentials/jwt.ts';
import { appJwt, importAppPrivateKey } from './credentials/jwt.ts';
import type { GitHubClient, GitHubOptions, Secret } from './index.ts';
import { GitHub, GitHubError, makeGitHub } from './index.ts';

export type { StoredInstallationToken } from './credentials/installation-token-store.ts';
export { InstallationTokenStore } from './credentials/installation-token-store.ts';
export type { AppCredentials, InstallationScope, InstallationTokenGrantPolicy };
export { appJwt, InstallationTokenGrantError, importAppPrivateKey };

export type AppOptions = (
	AppCredentials | { readonly appId?: string | number; readonly jwt: Effect.Effect<Secret, GitHubError> }
) & {
	readonly clientOptions?: Omit<GitHubOptions, 'auth' | 'token'>;
	readonly webBaseUrl?: string;
};

const decodeCacheKey = Schema.decodeUnknownEffect(
	Schema.fromJsonString(
		Schema.Struct({
			id: Schema.Int.check(Schema.isGreaterThan(0)),
			scope: InstallationScope,
			grantPolicy: Schema.optional(InstallationTokenGrantPolicy),
		}),
	),
);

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

function cacheKey(id: number, scope: InstallationScope, grantPolicy?: InstallationTokenGrantPolicy) {
	return JSON.stringify({
		id,
		scope: {
			repositories: scope.repositories?.toSorted(),
			repository_ids: scope.repository_ids?.toSorted(),
			permissions:
				scope.permissions &&
				Object.fromEntries(Object.entries(scope.permissions).sort(([a], [b]) => a.localeCompare(b))),
		},
		grantPolicy: grantPolicy && {
			expectedRepositories: grantPolicy.expectedRepositories
				?.map(({ id, fullName }) => ({ id, fullName: fullName.toLowerCase() }))
				.toSorted((a, b) => a.id - b.id || a.fullName.localeCompare(b.fullName)),
		},
	});
}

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
	const lookup = Effect.fnUntraced(function* (key: string) {
		const { id, scope, grantPolicy } = yield* decodeCacheKey(key).pipe(
			Effect.mapError(() => new GitHubError({ message: 'Invalid GitHub installation or scope' })),
		);
		if (
			grantPolicy &&
			((!scope.repository_ids?.length && !scope.repositories?.length) || scope.permissions === undefined)
		)
			return yield* new InstallationTokenGrantError('InvalidScope');
		const sharedKey = yield* storage ? storage.storageKey(key) : Effect.undefined;
		if (storage && sharedKey) {
			const token = yield* storage.read(sharedKey);
			if (token) return { token, ttl: 0 };
		}
		const { data } = yield* client.raw('POST /app/installations/{installation_id}/access_tokens', {
			installation_id: id,
			data: scope,
		});
		const parsed = yield* decodeToken(data).pipe(
			Effect.mapError(() => new GitHubError({ message: 'Invalid GitHub installation token' })),
		);
		if (grantPolicy) yield* validateInstallationTokenGrant(data, scope, grantPolicy);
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
		(key: string) => (storage ? storage.exclusive(key, lookup(key)) : lookup(key)),
		{
			// Shared entries expire on completion. Coalesce all pending requests within this App.
			capacity: storage ? Number.POSITIVE_INFINITY : 1000,
			timeToLive: (result) => (Exit.isSuccess(result) ? result.value.ttl : 0),
		},
	);
	const installationToken = (
		id: number,
		scope: InstallationScope = {},
		policy?: InstallationTokenGrantPolicy,
	) => Cache.get(tokens, cacheKey(id, scope, policy)).pipe(Effect.map((entry) => entry.token));
	const invalidateInstallationToken = Effect.fnUntraced(function* (
		id: number,
		scope: InstallationScope = {},
		policy?: InstallationTokenGrantPolicy,
	) {
		const key = cacheKey(id, scope, policy);
		if (storage) {
			yield* storage.exclusive(key, Effect.flatMap(storage.storageKey(key), storage.remove));
		}
		yield* Cache.invalidate(tokens, key);
	});
	const installation = (id: number, scope: InstallationScope = {}, policy?: InstallationTokenGrantPolicy) =>
		makeGitHub({ ...options.clientOptions, token: installationToken(id, scope, policy) });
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
		installationLayer: (id: number, scope?: InstallationScope, policy?: InstallationTokenGrantPolicy) =>
			Layer.effect(GitHub, installation(id, scope, policy)),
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
