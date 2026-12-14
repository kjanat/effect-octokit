import { Clock, Context, Effect, Option, Redacted, Schema } from 'effect';
import { Base64Url } from 'effect/encoding';
import { GitHubError } from '../index.ts';

export interface StoredInstallationToken {
	readonly token: string;
	/** Absolute expiry in Unix milliseconds, including the refresh margin. */
	readonly expiresAt: number;
}

export class InstallationTokenStore extends Context.Service<
	InstallationTokenStore,
	{
		readonly get: (key: string) => Effect.Effect<unknown, Error>;
		readonly put: (key: string, value: StoredInstallationToken) => Effect.Effect<void, Error>;
		readonly delete: (key: string) => Effect.Effect<void, Error>;
	}
>()('@kjanat/effect-octokit/InstallationTokenStore') {}

const decodeRecord = Schema.decodeUnknownEffect(
	Schema.Struct({
		token: Schema.RedactedFromValue(Schema.NonEmptyString),
		expiresAt: Schema.Int,
	}),
);

const storeError = () => new GitHubError({ message: 'GitHub installation token storage failed' });

export const installationTokenStorage = Effect.fnUntraced(function* (
	baseUrl: string,
	appId?: string | number,
) {
	if (appId === undefined || !String(appId).trim()) return;
	const service = yield* Effect.serviceOption(InstallationTokenStore);
	if (Option.isNone(service)) return;
	const store = service.value;
	const storageKey = (key: string) =>
		Effect.tryPromise({
			try: async () => {
				const bytes = new TextEncoder().encode(JSON.stringify([baseUrl, String(appId), key]));
				const digest = await crypto.subtle.digest('SHA-256', bytes);
				return `github:installation:v1:${Base64Url.encode(new Uint8Array(digest))}`;
			},
			catch: storeError,
		});
	return {
		storageKey,
		read: Effect.fnUntraced(function* (key: string) {
			const raw = yield* store.get(key).pipe(Effect.mapError(storeError));
			if (raw == null) return;
			const record = yield* decodeRecord(raw).pipe(Effect.mapError(storeError));
			if (record.expiresAt > (yield* Clock.currentTimeMillis)) return record.token;
		}),
		write: (key: string, token: Redacted.Redacted<string>, expiresAt: number) =>
			store.put(key, { token: Redacted.value(token), expiresAt }).pipe(Effect.mapError(storeError)),
		remove: (key: string) => store.delete(key).pipe(Effect.mapError(storeError)),
	};
});
