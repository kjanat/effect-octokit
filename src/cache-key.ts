import { sha256 } from 'micro509/crypto';
import { base64UrlEncode } from 'micro509/jose';

export async function sha256CacheKey(identity: string) {
	return base64UrlEncode(await sha256(new TextEncoder().encode(identity)));
}
