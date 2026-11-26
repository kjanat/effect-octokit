// Only clients constructed here with fixed credentials can share a transport request.
export type ReadIdentity = 'token' | 'anonymous' | 'dynamic';
const identities = new WeakMap<object, ReadIdentity>();
export function identify<C extends object>(client: C, identity: ReadIdentity): C {
	identities.set(client, identity);
	return client;
}
export const identityOf = (client: object): ReadIdentity => identities.get(client) ?? 'dynamic';
