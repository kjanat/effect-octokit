/** Stable fingerprint for sorted endpoint names and route templates. */
export function fingerprint(entries: readonly (readonly [string, string])[]): string {
	let hash = 0xcbf29ce484222325n;
	for (const character of JSON.stringify(entries)) {
		hash = BigInt.asUintN(64, (hash ^ BigInt(character.charCodeAt(0))) * 0x100000001b3n);
	}
	return hash.toString(16);
}
