export type ReadCredentialMode = 'token' | 'anonymous' | 'dynamic';
const readCredentialModeByClient = new WeakMap<object, ReadCredentialMode>();
export function recordReadCredentialMode<Client extends object>(
	client: Client,
	readCredentialMode: ReadCredentialMode,
): Client {
	readCredentialModeByClient.set(client, readCredentialMode);
	return client;
}
export const readCredentialModeOf = (client: object): ReadCredentialMode =>
	readCredentialModeByClient.get(client) ?? 'dynamic';
