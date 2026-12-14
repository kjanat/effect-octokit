import { Clock, Effect, Predicate, Redacted, Result } from 'effect';
import { Base64, Base64Url } from 'effect/encoding';
import type { Secret } from '../index.ts';
import { GitHubError } from '../index.ts';

export interface AppCredentials {
	readonly appId: number | string;
	readonly privateKey: Secret | CryptoKey;
}

// Web Crypto imports PKCS#8. GitHub also supplies PKCS#1 RSA keys.
function privateKeyInfo(pem: string): Uint8Array<ArrayBuffer> {
	const match = /^-----BEGIN (RSA )?PRIVATE KEY-----\s([A-Za-z0-9+/=\s]+)-----END \1PRIVATE KEY-----$/.exec(
		pem.trim(),
	);
	if (!match) throw new Error('Invalid RSA key');
	const bytes = Result.getOrThrow(Base64.decode(match[2].replace(/\s/g, '')));
	if (!match[1]) return new Uint8Array(bytes);
	const length = (size: number) => {
		if (size < 256 || size > 65535) throw new Error('Invalid RSA key length');
		return [0x82, size >> 8, size & 255];
	};
	const versionAndRsaIdentifier = [2, 1, 0, 48, 13, 6, 9, 42, 134, 72, 134, 247, 13, 1, 1, 1, 5, 0];
	const body = [...versionAndRsaIdentifier, 4, ...length(bytes.length), ...bytes];
	return new Uint8Array([48, ...length(body.length), ...body]);
}

const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const header = Base64Url.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));

// Keep only resolved keys in isolate memory. In-flight promises can belong to another Worker request.
const signingKeys = new Map<string, CryptoKey>();
const signingFailure = () => new GitHubError({ message: 'Could not sign the GitHub App JWT' });

export const importAppPrivateKey = (pem: Secret) =>
	Effect.tryPromise({
		try: async () => {
			const bytes = privateKeyInfo(typeof pem === 'string' ? pem : Redacted.value(pem));
			const fingerprint = Base64Url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
			const cached = signingKeys.get(fingerprint);
			if (cached) return cached;
			const key = await crypto.subtle.importKey('pkcs8', bytes, algorithm, false, ['sign']);
			const oldest = signingKeys.keys().next();
			if (signingKeys.size >= 16 && !oldest.done) signingKeys.delete(oldest.value);
			signingKeys.set(fingerprint, key);
			return key;
		},
		catch: signingFailure,
	});

export const appJwt = Effect.fn('GitHub.appJwt')(function* ({ appId, privateKey }: AppCredentials) {
	const key =
		typeof privateKey === 'string' || Redacted.isRedacted(privateKey)
			? yield* importAppPrivateKey(privateKey)
			: privateKey;
	const now = Math.floor((yield* Clock.currentTimeMillis) / 1000);
	const payload = Base64Url.encode(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }));
	const signingInput = `${header}.${payload}`;
	return yield* Effect.tryPromise({
		try: async () => {
			if (
				!('hash' in key.algorithm) ||
				!Predicate.hasProperty(key.algorithm.hash, 'name') ||
				key.algorithm.hash.name !== 'SHA-256'
			)
				throw new Error('Expected an RS256 signing key');
			const signature = await crypto.subtle.sign(algorithm, key, new TextEncoder().encode(signingInput));
			return Redacted.make(`${signingInput}.${Base64Url.encode(new Uint8Array(signature))}`);
		},
		catch: signingFailure,
	});
});
