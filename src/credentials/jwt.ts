import { Clock, Effect, Redacted } from 'effect';
import { Base64Url } from 'effect/encoding';
import type { Secret } from '../index.ts';
import { GitHubError } from '../index.ts';

export interface AppCredentials {
	readonly appId: number | string;
	readonly privateKey: Secret | CryptoKey;
}

// Keep only resolved keys in isolate memory. In-flight promises can belong to another Worker request.
const signingKeys = new Map<string, CryptoKey>();
const signingFailure = () => new GitHubError({ message: 'Could not sign the GitHub App JWT' });
const missingDependency = () =>
	new GitHubError({ message: 'Install micro509@^0.20.0 to sign GitHub App JWTs' });

export const importAppPrivateKey = Effect.fn('GitHub.importAppPrivateKey')(function* (pem: Secret) {
	const keys = yield* Effect.promise(() => import('micro509/keys').catch(() => undefined));
	if (!keys) return yield* missingDependency();
	return yield* Effect.tryPromise({
		try: async () => {
			const text = typeof pem === 'string' ? pem : Redacted.value(pem);
			if (text.length > 8192) throw new RangeError('GitHub App PEM exceeds 8192 characters');
			const bytes = new TextEncoder().encode(text);
			const fingerprint = Base64Url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
			const cached = signingKeys.get(fingerprint);
			if (cached) return cached;
			const key = await keys.importPrivateKeyPemOrThrow(text, { kind: 'rsa' }, { extractable: false });
			const oldest = signingKeys.keys().next();
			if (signingKeys.size >= 16 && !oldest.done) signingKeys.delete(oldest.value);
			signingKeys.set(fingerprint, key);
			return key;
		},
		catch: signingFailure,
	});
});

export const appJwt = Effect.fn('GitHub.appJwt')(function* ({ appId, privateKey }: AppCredentials) {
	const jose = yield* Effect.promise(() => import('micro509/jose').catch(() => undefined));
	if (!jose) return yield* missingDependency();
	const key =
		typeof privateKey === 'string' || Redacted.isRedacted(privateKey)
			? yield* importAppPrivateKey(privateKey)
			: privateKey;
	const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
	const jwt = yield* Effect.tryPromise({
		try: () =>
			jose.signJwt({
				algorithm: 'RS256',
				privateKey: key,
				claims: { iat: now - 60, exp: now + 540, iss: appId },
			}),
		catch: signingFailure,
	});
	return Redacted.make(jwt);
});
