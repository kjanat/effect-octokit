import { Effect } from 'effect';
import type { StoredInstallationToken, StrictInstallationTokenRequest } from '../../src/app.ts';
import { InstallationTokenStore, makeApp } from '../../src/app.ts';

const scope = { repository_ids: [42], permissions: { actions: 'write' } } as const;
const repository = { id: 42, full_name: 'owner/project' };
const otherRepository = { id: 77, full_name: 'owner/other' };
const byId = {
	verification: 'strict',
	repositories: { by: 'id', ids: [42] },
	permissions: scope.permissions,
} as const satisfies StrictInstallationTokenRequest;
const pinned = {
	...byId,
	repositories: { by: 'identity', identities: [{ id: 42, fullName: 'Owner/Project' }] },
} as const satisfies StrictInstallationTokenRequest;
const bothPinned = {
	...pinned,
	repositories: {
		by: 'identity',
		identities: [
			{ id: 42, fullName: 'Owner/Project' },
			{ id: 77, fullName: 'Owner/Other' },
		],
	},
} as const satisfies StrictInstallationTokenRequest;
const exact = { repositories: [repository], permissions: scope.permissions };
const both = { ...exact, repositories: [repository, otherRepository] };

function fixture(grants: object[], headers?: Record<string, string>) {
	const methods: string[] = [];
	const requests: { body: unknown; authorization: string | null }[] = [];
	const records = new Map<string, StoredInstallationToken>();
	let reads = 0;
	let writes = 0;
	const store = InstallationTokenStore.of({
		get: (key) =>
			Effect.sync(() => {
				reads++;
				return records.get(key);
			}),
		put: (key, value) =>
			Effect.sync(() => {
				writes++;
				records.set(key, value);
			}),
		delete: (key) =>
			Effect.sync(() => {
				records.delete(key);
			}),
	});
	const fetch = async (url: string, init: RequestInit) => {
		methods.push(init.method ?? 'GET');
		const authorization = new Headers(init.headers).get('authorization');
		if (!url.endsWith('/access_tokens')) return Response.json({ authorization });
		requests.push({ authorization, body: await new Response(init.body).json() });
		return Response.json(
			{
				token: `secret-installation-${requests.length}`,
				expires_at: '1970-01-01T01:00:00Z',
				...grants.shift(),
			},
			{ headers },
		);
	};
	const make = (appId = 3, baseUrl?: string) =>
		makeApp({ appId, jwt: Effect.succeed('app-jwt'), clientOptions: { fetch, baseUrl } });
	return { make, fetch, methods, requests, records, store, reads: () => reads, writes: () => writes };
}

export { both, bothPinned, byId, exact, fixture, otherRepository, pinned, repository, scope };
