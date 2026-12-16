import { expect, test } from 'bun:test';
import { Effect, Redacted } from 'effect';
import { TestClock } from 'effect/testing';
import type { StoredInstallationToken } from '../../src/app.ts';
import { InstallationTokenGrantError, InstallationTokenStore, makeApp } from '../../src/app.ts';
import { GitHub } from '../../src/index.ts';

const scope = { repository_ids: [42], permissions: { actions: 'write' } };
const repository = { id: 42, full_name: 'owner/project' };
const policy = { expectedRepositories: [{ id: 42, fullName: 'Owner/Project' }] };
const exact = { repositories: [repository], permissions: { actions: 'write' } };

function fixture(grants: object[]) {
	const requests: { body: unknown; authorization: string | null }[] = [];
	const fetch = async (url: string, init: RequestInit) => {
		const authorization = new Headers(init.headers).get('authorization');
		if (!url.endsWith('/access_tokens')) return Response.json({ authorization });
		requests.push({ authorization, body: await new Response(init.body).json() });
		return Response.json({
			token: `secret-installation-${requests.length}`,
			expires_at: '1970-01-01T01:00:00Z',
			...grants.shift(),
		});
	};
	const make = () => makeApp({ appId: 3, jwt: Effect.succeed('app-jwt'), clientOptions: { fetch } });
	return { make, requests };
}

test('validates grants for token lookups, clients and layers before using the token', async () => {
	const { make, requests } = fixture([
		{},
		exact,
		{ ...exact, permissions: { actions: 'write', metadata: 'read' } },
	]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			expect(Redacted.value(yield* app.installationToken(5, scope))).toBe('secret-installation-1');
			expect(Redacted.value(yield* app.installationToken(5, scope, policy))).toBe('secret-installation-2');
			const client = yield* app.installation(5, scope, policy);
			const result = yield* client.raw('GET /installation/repositories');
			expect(result.data).toEqual({ authorization: 'Bearer secret-installation-2' });

			const namedScope = { repositories: ['PROJECT'], permissions: scope.permissions };
			const layer = app.installationLayer(5, namedScope, {});
			const layered = yield* Effect.flatMap(GitHub, (github) =>
				github.raw('GET /installation/repositories'),
			).pipe(Effect.provide(layer));
			expect(layered.data).toEqual({ authorization: 'Bearer secret-installation-3' });
			expect(requests).toEqual([
				{ body: scope, authorization: 'Bearer app-jwt' },
				{ body: scope, authorization: 'Bearer app-jwt' },
				{ body: namedScope, authorization: 'Bearer app-jwt' },
			]);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each(
	(
		[
			[{}, 'InvalidRepositoryGrant'],
			[{ repositories: [repository] }, 'InvalidPermissionGrant'],
			[{ ...exact, repositories: [] }, 'RepositoryMismatch'],
			[{ ...exact, repositories: [{ id: 41, full_name: repository.full_name }] }, 'RepositoryMismatch'],
			[{ ...exact, repositories: [{ id: 42, full_name: 'other/project' }] }, 'RepositoryMismatch'],
			[{ ...exact, repositories: [repository, { id: 41, full_name: 'owner/extra' }] }, 'RepositoryMismatch'],
			[{ ...exact, repositories: [repository, repository] }, 'RepositoryMismatch'],
			[{ ...exact, permissions: {} }, 'PermissionMismatch'],
			[{ ...exact, permissions: { actions: 'read' } }, 'PermissionMismatch'],
			[{ ...exact, permissions: { actions: 'write', contents: 'read' } }, 'PermissionMismatch'],
			[{ ...exact, permissions: { actions: 'write', metadata: 'write' } }, 'PermissionMismatch'],
		] as const
	).map(([grant, reason]) => [reason, grant] as const),
)('rejects invalid grant %# (%s) and allows a later mint', async (reason, grant) => {
	const { make, requests } = fixture([grant, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			const lookup = app.installationToken(5, scope, policy);
			const failure = yield* Effect.flip(lookup);
			expect(failure).toBeInstanceOf(InstallationTokenGrantError);
			expect(failure).toHaveProperty('reason', reason);
			expect(failure.cause).toBeUndefined();
			expect(failure.data).toBeUndefined();
			expect(JSON.stringify(failure)).not.toContain('secret-installation');
			expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
			expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
			expect(requests).toHaveLength(2);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('rejects an incomplete scope and propagates strict failures through clients and layers', async () => {
	const { make, requests } = fixture([{}, {}]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			for (const missing of [undefined, { repository_ids: [42] }, { permissions: scope.permissions }]) {
				expect(yield* Effect.flip(app.installationToken(5, missing, {}))).toHaveProperty(
					'reason',
					'InvalidScope',
				);
			}
			expect(requests).toHaveLength(0);
			const client = yield* app.installation(5, scope, {});
			const request = yield* Effect.flip(client.raw('GET /installation/repositories'));
			expect(request).toBeInstanceOf(InstallationTokenGrantError);
			const layered = yield* Effect.flatMap(GitHub, (github) =>
				github.raw('GET /installation/repositories'),
			).pipe(Effect.provide(app.installationLayer(5, scope, {})), Effect.flip);
			expect(layered).toBeInstanceOf(InstallationTokenGrantError);
			expect(requests).toHaveLength(2);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('isolates permissive and strict entries and each strict policy in the shared store', async () => {
	const records = new Map<string, StoredInstallationToken>();
	const store = InstallationTokenStore.of({
		get: (key) => Effect.sync(() => records.get(key)),
		put: (key, value) =>
			Effect.sync(() => {
				records.set(key, value);
			}),
		delete: (key) =>
			Effect.sync(() => {
				records.delete(key);
			}),
	});
	const { make, requests } = fixture([{}, {}, exact, exact, exact]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const first = yield* make();
			const second = yield* make();
			expect(Redacted.value(yield* first.installationToken(5, scope))).toBe('secret-installation-1');
			const lookup = second.installationToken(5, scope, {});
			expect(yield* Effect.flip(lookup)).toHaveProperty('reason', 'InvalidRepositoryGrant');
			expect([...records.values()].map(({ token }) => token)).toEqual(['secret-installation-1']);
			expect(Redacted.value(yield* lookup)).toBe('secret-installation-3');
			expect(Redacted.value(yield* first.installationToken(5, scope, policy))).toBe('secret-installation-4');
			expect(Redacted.value(yield* second.installationToken(5, scope, policy))).toBe('secret-installation-4');
			expect(Redacted.value(yield* first.installationToken(5, scope))).toBe('secret-installation-1');
			yield* second.invalidateInstallationToken(5, scope, policy);
			expect(Redacted.value(yield* lookup)).toBe('secret-installation-3');
			expect(Redacted.value(yield* first.installationToken(5, scope, policy))).toBe('secret-installation-5');
			expect(requests).toHaveLength(5);
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});
