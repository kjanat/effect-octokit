import { Cache, Clock, DateTime, Effect, Exit, Layer, Schema, Stream } from 'effect';
import type { AppCredentials } from './credentials/jwt.ts';
import { appJwt } from './credentials/jwt.ts';
import type { GitHubClient, GitHubOptions, Secret } from './index.ts';
import { GitHub, GitHubError, makeGitHub } from './index.ts';

export type { AppCredentials };
export { appJwt };

export type AppOptions = (AppCredentials | { readonly jwt: Effect.Effect<Secret, GitHubError> }) & {
	readonly clientOptions?: Omit<GitHubOptions, 'auth' | 'token'>;
	readonly webBaseUrl?: string;
};

const InstallationScope = Schema.Struct({
	repositories: Schema.optional(Schema.Array(Schema.String)),
	repository_ids: Schema.optional(Schema.Array(Schema.Int)),
	permissions: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});

export type InstallationScope = typeof InstallationScope.Type;

const decodeCacheKey = Schema.decodeUnknownEffect(
	Schema.fromJsonString(
		Schema.Struct({
			id: Schema.Int.check(Schema.isGreaterThan(0)),
			scope: InstallationScope,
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

function cacheKey(id: number, scope: InstallationScope) {
	return JSON.stringify({
		id,
		scope: {
			repositories: scope.repositories?.toSorted(),
			repository_ids: scope.repository_ids?.toSorted(),
			permissions:
				scope.permissions &&
				Object.fromEntries(Object.entries(scope.permissions).sort(([a], [b]) => a.localeCompare(b))),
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
	const tokens = yield* Cache.makeWith(
		Effect.fnUntraced(function* (key: string) {
			const { id, scope } = yield* decodeCacheKey(key).pipe(
				Effect.mapError(() => new GitHubError({ message: 'Invalid GitHub installation or scope' })),
			);
			const { data } = yield* client.raw('POST /app/installations/{installation_id}/access_tokens', {
				installation_id: id,
				data: scope,
			});
			const parsed = yield* decodeToken(data).pipe(
				Effect.mapError(() => new GitHubError({ message: 'Invalid GitHub installation token' })),
			);
			const remaining = DateTime.toEpochMillis(parsed.expires_at) - (yield* Clock.currentTimeMillis);
			if (remaining <= 0)
				return yield* new GitHubError({ message: 'GitHub returned an expired installation token' });
			return { token: parsed.token, ttl: Math.max(0, remaining - 60_000) };
		}),
		{
			capacity: 1000,
			timeToLive: (result) => (Exit.isSuccess(result) ? result.value.ttl : 0),
		},
	);
	const installationToken = (id: number, scope: InstallationScope = {}) =>
		Cache.get(tokens, cacheKey(id, scope)).pipe(Effect.map((entry) => entry.token));
	const invalidateInstallationToken = (id: number, scope: InstallationScope = {}) =>
		Cache.invalidate(tokens, cacheKey(id, scope));
	const installation = (id: number, scope: InstallationScope = {}) =>
		makeGitHub({ ...options.clientOptions, token: installationToken(id, scope) });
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
		installationLayer: (id: number, scope?: InstallationScope) =>
			Layer.effect(GitHub, installation(id, scope)),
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
