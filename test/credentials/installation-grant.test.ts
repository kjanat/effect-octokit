import { expect, test } from 'bun:test';
import { inspect } from 'node:util';
import { Effect, Redacted } from 'effect';
import { TestClock } from 'effect/testing';
import type { StoredInstallationToken, StrictInstallationTokenRequest } from '../../src/app.ts';
import { InstallationTokenGrantError, InstallationTokenStore, makeApp } from '../../src/app.ts';
import { GitHub, GitHubError, safeDiagnostic } from '../../src/index.ts';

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

function fixture(grants: object[]) {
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
		const authorization = new Headers(init.headers).get('authorization');
		if (!url.endsWith('/access_tokens')) return Response.json({ authorization });
		requests.push({ authorization, body: await new Response(init.body).json() });
		return Response.json({
			token: `secret-installation-${requests.length}`,
			expires_at: '1970-01-01T01:00:00Z',
			...grants.shift(),
		});
	};
	const make = (appId = 3, baseUrl?: string) =>
		makeApp({ appId, jwt: Effect.succeed('app-jwt'), clientOptions: { fetch, baseUrl } });
	return { make, requests, records, store, reads: () => reads, writes: () => writes };
}

test('reuses one pinned request through token, client, layer and invalidation and mints lazily', async () => {
	const { make, requests } = fixture([
		{},
		exact,
		{ ...exact, permissions: { actions: 'write', metadata: 'read' } },
	]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			const client = yield* app.installation(5, pinned);
			const layer = app.installationLayer(5, pinned);
			const get = Effect.flatMap(GitHub, (github) => github.raw('GET /installation/repositories'));
			yield* Effect.provide(GitHub, layer);
			expect(requests).toHaveLength(0);

			expect(Redacted.value(yield* app.installationToken(5, scope))).toBe('secret-installation-1');
			expect(Redacted.value(yield* app.installationToken(5, pinned))).toBe('secret-installation-2');
			expect((yield* client.raw('GET /installation/repositories')).data).toEqual({
				authorization: 'Bearer secret-installation-2',
			});
			expect((yield* get.pipe(Effect.provide(layer))).data).toEqual({
				authorization: 'Bearer secret-installation-2',
			});

			yield* app.invalidateInstallationToken(5, pinned);
			expect((yield* get.pipe(Effect.provide(layer))).data).toEqual({
				authorization: 'Bearer secret-installation-3',
			});
			expect(requests).toEqual(
				Array.from({ length: 3 }, () => ({ body: scope, authorization: 'Bearer app-jwt' })),
			);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each(['memory', 'shared'] as const)(
	'canonicalizes repository names for lookup and invalidation (%s)',
	async (mode) => {
		const { make, requests, store } = fixture([
			exact,
			exact,
			{
				repositories: [repository, otherRepository],
				permissions: { actions: 'write', contents: 'read' },
			},
		]);
		const named = (name: string): StrictInstallationTokenRequest => ({
			...byId,
			repositories: { by: 'name', names: [name] },
		});
		const check = Effect.gen(function* () {
			const first = yield* make();
			const second = mode === 'shared' ? yield* make() : first;
			const token = yield* first.installationToken(5, named('Project'));
			expect(requests).toHaveLength(1);
			expect(yield* second.installationToken(5, named('project'))).toEqual(token);
			expect(requests).toHaveLength(1);
			yield* second.invalidateInstallationToken(5, named('PROJECT'));
			expect(Redacted.value(yield* first.installationToken(5, named('Project')))).toBe(
				'secret-installation-2',
			);
			expect(requests).toHaveLength(2);
			expect(requests[0].body).toEqual({ repositories: ['project'], permissions: scope.permissions });

			const results = yield* Effect.all(
				[
					first.installationToken(5, {
						...named('Other'),
						repositories: { by: 'name', names: ['Project', 'Other'] },
						permissions: { contents: 'read', actions: 'write' },
					}),
					second.installationToken(5, {
						...named('other'),
						repositories: { by: 'name', names: ['other', 'project'] },
						permissions: { actions: 'write', contents: 'read' },
					}),
				],
				{ concurrency: 2 },
			);
			expect(results.map(Redacted.value)).toEqual(['secret-installation-3', 'secret-installation-3']);
			expect(requests).toHaveLength(3);
			expect(Object.keys((requests[2].body as { permissions: object }).permissions)).toEqual([
				'actions',
				'contents',
			]);
			expect(requests[2].body).toEqual({
				repositories: ['other', 'project'],
				permissions: { actions: 'write', contents: 'read' },
			});
		}).pipe(Effect.provide(TestClock.layer()));
		await Effect.runPromise(
			mode === 'shared' ? check.pipe(Effect.provideService(InstallationTokenStore, store)) : check,
		);
	},
);

test('rejects invalid strict input before accessing either cache or GitHub', async () => {
	const { make, requests, store, reads, writes } = fixture([]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			const invalid = [
				{ ...byId, repositories: { by: 'id', ids: [42, 42] } },
				{ ...byId, repositories: { by: 'id', ids: [42], identities: [{ id: 77, fullName: 'owner/other' }] } },
				{ ...byId, repositories: { by: 'id', ids: [42], identities: [] } },
				{ ...byId, repositories: { by: 'id', ids: [0] } },
				{ ...byId, repositories: { by: 'name', names: ['Project', 'project'] } },
				{ ...byId, repositories: { by: 'name', names: ['owner/project'] } },
				{ ...byId, repositories: { by: 'id', ids: [] } },
				{ ...pinned, repositories: { by: 'identity', identities: [] } },
				{
					...pinned,
					repositories: {
						by: 'identity',
						identities: [
							{ id: 42, fullName: 'Owner/Project' },
							{ id: 42, fullName: 'Owner/Other' },
						],
					},
				},
				{
					...pinned,
					repositories: {
						by: 'identity',
						identities: [
							{ id: 42, fullName: 'Owner/Project' },
							{ id: 77, fullName: 'owner/project' },
						],
					},
				},
				{ ...pinned, repository_ids: [77] },
				{ ...byId, permissions: undefined },
				{ ...byId, permissions: { actions: 'invalid' } },
				{ ...byId, verification: 'unknown' },
			] as const;
			for (const request of invalid) {
				const failure = yield* Effect.flip(
					app.installationToken(5, request as StrictInstallationTokenRequest),
				);
				expect(failure).toBeInstanceOf(InstallationTokenGrantError);
				expect(safeDiagnostic(failure).reason).toBe('InvalidScope');
			}

			const obsolete = [
				// @ts-expect-error The former preview's third argument has no public overload.
				app.installationToken(5, { ...scope, repository_ids: [42, 42] }, {}),
				// @ts-expect-error A strict request selects repositories once.
				app.installationToken(5, scope, { expectedRepositories: [{ id: 77, fullName: 'owner/other' }] }),
				// @ts-expect-error A strict request selects a nonempty set.
				app.installationToken(5, scope, { expectedRepositories: [] }),
			];
			for (const request of obsolete) {
				expect(yield* Effect.flip(request)).toBeInstanceOf(InstallationTokenGrantError);
				expect(safeDiagnostic(yield* Effect.flip(request)).reason).toBe('InvalidScope');
			}

			const badRequest = invalid[0] as unknown as StrictInstallationTokenRequest;
			const client = yield* app.installation(5, badRequest);
			const get = Effect.flatMap(GitHub, (github) => github.raw('GET /installation/repositories'));
			for (const operation of [
				client.raw('GET /installation/repositories'),
				get.pipe(Effect.provide(app.installationLayer(5, badRequest))),
				app.invalidateInstallationToken(5, badRequest),
			]) {
				expect(safeDiagnostic(yield* Effect.flip(operation)).reason).toBe('InvalidScope');
			}
			expect(requests).toHaveLength(0);
			expect(reads()).toBe(0);
			expect(writes()).toBe(0);
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});

test.each([
	['InvalidRepositoryGrant', {}],
	['InvalidRepositoryGrant', { ...exact, repositories: [{ id: '42', full_name: repository.full_name }] }],
	['InvalidRepositoryGrant', { ...exact, repositories: [{ id: 42 }] }],
	['InvalidRepositoryGrant', { ...exact, repositories: [{ full_name: repository.full_name }] }],
	['InvalidPermissionGrant', { repositories: [repository] }],
	['InvalidPermissionGrant', { ...exact, permissions: { actions: 3 } }],
	['RepositoryMismatch', { ...exact, repositories: [] }],
	['RepositoryMismatch', { ...exact, repositories: [{ id: 41, full_name: repository.full_name }] }],
	['RepositoryMismatch', { ...exact, repositories: [{ id: 42, full_name: 'other/project' }] }],
	['RepositoryMismatch', { ...exact, repositories: [repository, otherRepository] }],
	['RepositoryMismatch', { ...exact, repositories: [repository, repository] }],
	['PermissionMismatch', { ...exact, permissions: {} }],
	['PermissionMismatch', { ...exact, permissions: { actions: 'read' } }],
	['PermissionMismatch', { ...exact, permissions: { actions: 'write', contents: 'read' } }],
	['PermissionMismatch', { ...exact, permissions: { actions: 'write', metadata: 'write' } }],
] as const)('rejects %s without caching the grant and allows a later mint', async (reason, grant) => {
	const run = (withStore: boolean) => {
		const { make, requests, writes, store } = fixture([grant, exact]);
		const check = Effect.gen(function* () {
			const app = yield* make();
			const lookup = app.installationToken(5, pinned);
			const failure = yield* Effect.flip(lookup);
			expect(failure).toBeInstanceOf(InstallationTokenGrantError);
			expect(failure).toBeInstanceOf(GitHubError);
			expect(safeDiagnostic(failure).reason).toBe(reason);
			expect(writes()).toBe(0);
			expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
			expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
			expect(writes()).toBe(withStore ? 1 : 0);
			expect(requests).toHaveLength(2);
		}).pipe(Effect.provide(TestClock.layer()));
		return Effect.runPromise(
			withStore ? check.pipe(Effect.provideService(InstallationTokenStore, store)) : check,
		);
	};
	await run(false);
	await run(true);
});

test('checks ID-to-name pairing and carries a safe terminal reason through Effect and workflow output', async () => {
	const { make, requests } = fixture([
		{
			...both,
			repositories: [
				{ id: 42, full_name: otherRepository.full_name },
				{ id: 77, full_name: repository.full_name },
			],
		},
		{ ...both, repositories: [otherRepository, repository] },
	]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			const client = yield* app.installation(5, bothPinned);
			const diagnostic = yield* client.raw('GET /installation/repositories').pipe(
				Effect.asVoid,
				Effect.catchIf(
					(error) => error instanceof InstallationTokenGrantError,
					(error) => {
						expect(error.reason).toBe('RepositoryMismatch');
						expect(error.cause).toBeUndefined();
						expect(error.data).toBeUndefined();
						const workflow = error.toWorkflowFailure();
						expect(workflow).toEqual({
							_tag: 'GitHubError',
							status: undefined,
							requestId: undefined,
							reason: 'RepositoryMismatch',
							kind: 'Other',
							isRetryable: false,
							retryAfterMs: undefined,
						});
						for (const projection of [JSON.stringify(workflow), JSON.stringify(error), inspect(error)]) {
							expect(projection).toContain('RepositoryMismatch');
							expect(projection).not.toContain('secret-installation');
							expect(projection).not.toContain('owner/project');
							expect(projection).not.toContain('owner/other');
							expect(projection).not.toContain('full_name');
						}
						return Effect.succeed(safeDiagnostic(error));
					},
				),
			);
			expect(diagnostic?.reason).toBe('RepositoryMismatch');
			expect((yield* client.raw('GET /installation/repositories')).data).toEqual({
				authorization: 'Bearer secret-installation-2',
			});
			expect(requests[1].body).toEqual({ repository_ids: [42, 77], permissions: scope.permissions });
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('isolates policies, permission and repository sets, installations, Apps and origins in shared storage', async () => {
	const { make, requests, records, store } = fixture([
		{},
		exact,
		exact,
		both,
		{ ...exact, permissions: { actions: 'read' } },
		exact,
		exact,
		exact,
		both,
	]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const first = yield* make();
			const second = yield* make();
			const read = (token: ReturnType<typeof first.installationToken>) => Effect.map(token, Redacted.value);
			expect(yield* read(first.installationToken(5, scope))).toBe('secret-installation-1');
			expect(yield* read(second.installationToken(5, byId))).toBe('secret-installation-2');
			expect(yield* read(first.installationToken(5, pinned))).toBe('secret-installation-3');
			expect(yield* read(second.installationToken(5, bothPinned))).toBe('secret-installation-4');
			expect(yield* read(first.installationToken(5, { ...pinned, permissions: { actions: 'read' } }))).toBe(
				'secret-installation-5',
			);
			expect(yield* read(second.installationToken(6, pinned))).toBe('secret-installation-6');
			expect(yield* read((yield* make(4)).installationToken(5, pinned))).toBe('secret-installation-7');
			expect(
				yield* read((yield* make(3, 'https://enterprise.example/api/v3')).installationToken(5, pinned)),
			).toBe('secret-installation-8');
			const reordered = {
				...bothPinned,
				repositories: {
					by: 'identity',
					identities: [
						{ id: 77, fullName: 'owner/OTHER' },
						{ id: 42, fullName: 'owner/project' },
					],
				},
			} as const;
			expect(yield* read(first.installationToken(5, reordered))).toBe('secret-installation-4');
			expect(requests).toHaveLength(8);
			yield* second.invalidateInstallationToken(5, reordered);
			expect(records.size).toBe(7);
			expect(yield* read(second.installationToken(5, byId))).toBe('secret-installation-2');
			expect(yield* read(first.installationToken(5, bothPinned))).toBe('secret-installation-9');
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});
