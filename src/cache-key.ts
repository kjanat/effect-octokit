import { Base64Url } from 'effect/encoding';
import { sha256 } from 'micro509/crypto';

export async function sha256CacheKey(identity: string) {
	return Base64Url.encode(await sha256(new TextEncoder().encode(identity)));
}
