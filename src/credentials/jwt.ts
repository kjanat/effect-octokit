import { Cache, Clock, Effect, Redacted } from 'effect';
import { signJwt } from 'micro509/jose';
import { importPrivateKeyPemOrThrow } from 'micro509/keys';
import { sha256CacheKey } from '../cache-key.ts';
import type { Secret } from '../index.ts';
import { GitHubError } from '../index.ts';
import { credentialCache } from './credential-cache.ts';

export interface AppCredentials {
	readonly appId: number | string;
	readonly privateKey: Secret | CryptoKey;
}

// Keep only resolved keys in isolate memory. In-flight promises can belong to another Worker request.
const signingKeys = new Map<string, CryptoKey>();
const signingFailure = () => new GitHubError({ message: 'Could not sign the GitHub App JWT' });
const privateKeyImportOptions = { extractable: false, maxInputChars: 8192 } as const;

export const importAppPrivateKey = Effect.fn('GitHub.importAppPrivateKey')(function* (pem: Secret) {
	return yield* Effect.tryPromise({
		try: async () => {
			const text = typeof pem === 'string' ? pem : Redacted.value(pem);
			const importKey = () => importPrivateKeyPemOrThrow(text, { kind: 'rsa' }, privateKeyImportOptions);
			// Let the importer reject oversized inputs before allocating UTF-8 bytes for the cache.
			if (text.length > privateKeyImportOptions.maxInputChars) return importKey();
			const fingerprint = await sha256CacheKey(text);
			const cached = signingKeys.get(fingerprint);
			if (cached) return cached;
			const key = await importKey();
			const oldest = signingKeys.keys().next();
			if (signingKeys.size >= 16 && !oldest.done) signingKeys.delete(oldest.value);
			signingKeys.set(fingerprint, key);
			return key;
		},
		catch: signingFailure,
	});
});

const signAppJwt = Effect.fn('GitHub.appJwt')(function* ({ appId, privateKey }: AppCredentials) {
	const key =
		typeof privateKey === 'string' || Redacted.isRedacted(privateKey)
			? yield* importAppPrivateKey(privateKey)
			: privateKey;
	const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
	const exp = now + 540;
	const jwt = yield* Effect.tryPromise({
		try: () =>
			signJwt({
				algorithm: 'RS256',
				privateKey: key,
				claims: { iat: now - 60, exp, iss: appId },
			}),
		catch: signingFailure,
	});
	return { token: Redacted.make(jwt), expiresAt: exp * 1000 };
});

export const appJwt = (credentials: AppCredentials) =>
	Effect.map(signAppJwt(credentials), (entry) => entry.token);

export const appJwtProvider = (credentials: AppCredentials) =>
	Effect.map(
		credentialCache(() => signAppJwt(credentials), 1),
		(cache) => Cache.get(cache, 'jwt'),
	);
