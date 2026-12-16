import { generateKeyPairSync, sign } from 'node:crypto';

export const encodeClaims = (claims: object) => Buffer.from(JSON.stringify(claims)).toString('base64url');

export function oidcSigningFixture() {
	const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
	const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'one', use: 'sig', alg: 'RS256' };
	return {
		jwk,
		token: (claims: object, header: object = {}) => {
			const input = `${encodeClaims({ kid: jwk.kid, alg: 'RS256', typ: 'JWT', ...header })}.${encodeClaims(claims)}`;
			return `${input}.${sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}`;
		},
	};
}
