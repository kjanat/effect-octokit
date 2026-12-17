import { expect, expectTypeOf, test } from 'bun:test';
import { inspect } from 'node:util';
import { Array as Arr, Clock, Effect, Fiber, Latch, Redacted } from 'effect';
import { HttpClientRequest } from 'effect/http';
import { TestClock } from 'effect/testing';
import type { StoredInstallationToken, StrictInstallationTokenRequest } from '../../src/app.ts';
import { InstallationTokenGrantError, InstallationTokenStore, makeApp } from '../../src/app.ts';
import { appPermissionLevels } from '../../src/generated/app-permissions.ts';
import components from '../../src/generated/rest/components-other-webhooks.json' with { type: 'json' };
import type { Endpoints } from '../../src/index.ts';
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
				{ ...byId, permissions: new Map([['actions', 'write']]) },
				{ ...byId, permissions: null },
				{ ...byId, permissions: [] },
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
			for (const operation of [
				app.installation(5, badRequest),
				Effect.provide(GitHub, app.installationLayer(5, badRequest)),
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
	['InvalidRepositoryGrant', { ...exact, repository_selection: 'unexpected' }],
	['RepositoryMismatch', { ...exact, repository_selection: 'all' }],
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
	['PermissionMismatch', { ...exact, permissions: { actions: 'write', future_permission: 'read' } }],
	['PermissionMismatch', { ...exact, permissions: {} }],
	['PermissionMismatch', { ...exact, permissions: { actions: 'read' } }],
	['PermissionMismatch', { ...exact, permissions: { actions: 'write', contents: 'read' } }],
	['PermissionMismatch', { ...exact, permissions: { actions: 'write', metadata: 'write' } }],
] as const)('rejects %s without caching the grant and allows a later mint', async (reason, grant) => {
	const run = (withStore: boolean) => {
		const { make, methods, requests, writes, store } = fixture([grant, exact], {
			'X-GitHub-Request-Id': 'ABC:123',
			'set-cookie': 'private-cookie',
		});
		const check = Effect.gen(function* () {
			const app = yield* make();
			const lookup = app.installationToken(5, pinned);
			const failure = yield* Effect.flip(lookup);
			expect(failure).toBeInstanceOf(InstallationTokenGrantError);
			expect(failure).toBeInstanceOf(GitHubError);
			expect(safeDiagnostic(failure)).toMatchObject({ reason, requestId: 'ABC:123' });
			expect(failure.toWorkflowFailure()).toMatchObject({ reason, requestId: 'ABC:123', isRetryable: false });
			expect(failure.headers).toEqual({ 'x-github-request-id': 'ABC:123' });
			for (const text of [
				inspect(failure),
				JSON.stringify(failure),
				JSON.stringify(failure.toWorkflowFailure()),
			]) {
				expect(text).toContain('ABC:123');
				expect(text).not.toContain('private-cookie');
				expect(text).not.toContain('secret-installation');
				expect(text).not.toContain('owner/project');
			}
			expect(methods).toEqual(['POST']);
			expect(writes()).toBe(0);
			expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
			expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
			expect(writes()).toBe(withStore ? 1 : 0);
			expect(methods).toEqual(['POST', 'POST']);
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

const permissionFields = components['app-permissions'].properties;
const allowedPairs = Object.entries(permissionFields).flatMap(([name, field]) =>
	field.enum.map((level) => ({ [name]: level })),
);

test('mints each permission and level described by the REST component', async () => {
	type Parameters = Endpoints['POST /app/installations/{installation_id}/access_tokens']['parameters'];
	type Levels = typeof appPermissionLevels;
	type Permissions = { readonly [K in keyof Levels]?: Levels[K][number] };
	expectTypeOf<Permissions>().toEqualTypeOf<Readonly<NonNullable<Parameters['permissions']>>>();
	expectTypeOf<StrictInstallationTokenRequest['permissions']>().toEqualTypeOf<Permissions>();
	expect<Readonly<Record<string, readonly string[]>>>(appPermissionLevels).toEqual(
		Object.fromEntries(Object.entries(permissionFields).map(([name, field]) => [name, field.enum])),
	);
	expect(Object.keys(permissionFields)).toHaveLength(57);
	expect(allowedPairs).toHaveLength(114);
	const { make, requests } = fixture(allowedPairs.map((permissions) => ({ ...exact, permissions })));
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			for (const permissions of allowedPairs) {
				yield* app.installationToken(5, { ...byId, permissions });
				expect(requests.at(-1)?.body).toEqual({ ...scope, permissions });
			}
			expect(requests).toHaveLength(allowedPairs.length);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('rejects unknown names and invalid levels before store access or HTTP', async () => {
	const { make, requests, store, reads, writes } = fixture([]);
	const invalidLevels: object[] = [
		{ organization_events: 'write' },
		{ workflows: 'read' },
		{ actions: 'admin' },
		{ repository_projects: 'owner' },
		{ actions: 'invalid' },
		{ actions: undefined },
		{ actions: 'write', workflows: false },
	];
	for (const [name, field] of Object.entries(permissionFields)) {
		for (const level of ['read', 'write', 'admin']) {
			if (!field.enum.includes(level)) invalidLevels.push({ [name]: level });
		}
	}
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			for (const [reason, cases] of [
				['InvalidPermissionLevel', invalidLevels],
				[
					'UnknownPermission',
					[{ future_name: 'read' }, { actions: 'read', future_name: 'read' }, { constructor: 'read' }],
				],
			] as const) {
				for (const permissions of cases) {
					const request = { ...byId, permissions } as StrictInstallationTokenRequest;
					const error = yield* Effect.flip(app.installationToken(5, request));
					expect(error).toBeInstanceOf(InstallationTokenGrantError);
					expect(error.toWorkflowFailure()).toMatchObject({ reason, isRetryable: false });
					expect(JSON.stringify(error)).not.toContain('future_name');
				}
			}
			expect(requests).toHaveLength(0);
			expect(reads()).toBe(0);
			expect(writes()).toBe(0);
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});

test('distinguishes omitted permissions, an explicit empty grant and a permissive future permission', async () => {
	const { make, requests } = fixture([
		exact,
		{ ...exact, permissions: { metadata: 'read' } },
		{ ...exact, permissions: {} },
		{},
	]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			// @ts-expect-error Missing permissions must fail for untyped callers too.
			const missing = app.installationToken(5, { verification: 'strict', repositories: byId.repositories });
			expect(safeDiagnostic(yield* Effect.flip(missing)).reason).toBe('InvalidScope');
			expect(requests).toHaveLength(0);
			const empty = { ...byId, permissions: {} };
			expect(safeDiagnostic(yield* Effect.flip(app.installationToken(5, empty))).reason).toBe(
				'PermissionMismatch',
			);
			yield* app.installationToken(5, empty);
			yield* app.installationToken(6, empty);
			const future = { ...scope, permissions: { future_name: 'manage' } };
			yield* app.installationToken(5, future);
			const emptyBody = { ...scope, permissions: {} };
			expect(requests.map(({ body }) => body)).toEqual([emptyBody, emptyBody, emptyBody, future]);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('requires explicit metadata access to match exactly', async () => {
	const { make, requests } = fixture([
		{ ...exact, permissions: {} },
		{ ...exact, permissions: { metadata: 'read' } },
		{ ...exact, permissions: { metadata: 'write' } },
	]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			const lookup = app.installationToken(5, { ...byId, permissions: { metadata: 'write' } });
			expect(safeDiagnostic(yield* Effect.flip(lookup)).reason).toBe('PermissionMismatch');
			expect(safeDiagnostic(yield* Effect.flip(lookup)).reason).toBe('PermissionMismatch');
			yield* lookup;
			expect(requests).toHaveLength(3);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test('leaves a version-specific HTTP refusal to GitHub and preserves the strict model', async () => {
	const versions: (string | null)[] = [];
	const app = await Effect.runPromise(
		makeApp({
			jwt: Effect.succeed('app'),
			clientOptions: {
				apiVersion: '2022-11-28',
				fetch: async (_url, init) => {
					versions.push(new Headers(init.headers).get('x-github-api-version'));
					return Response.json({ message: 'Not available to this installation' }, { status: 422 });
				},
			},
		}),
	);
	// @ts-expect-error A different version header does not change the pinned model.
	const invalid = app.installationToken(5, { ...byId, permissions: { workflows: 'read' } });
	expect(safeDiagnostic(await Effect.runPromise(Effect.flip(invalid))).reason).toBe('InvalidPermissionLevel');
	expect(versions).toHaveLength(0);
	const error = await Effect.runPromise(Effect.flip(app.installationToken(5, byId)));
	expect(error).toBeInstanceOf(GitHubError);
	expect(error).not.toBeInstanceOf(InstallationTokenGrantError);
	expect(error.status).toBe(422);
	expect(versions).toEqual(['2022-11-28']);
});

const mixed = {
	organization_events: 'read',
	workflows: 'write',
	actions: 'read',
	repository_projects: 'admin',
} as const;
const changed = { ...mixed, actions: 'write' } as const;

test.each([
	['id', byId.repositories, { by: 'id', ids: [42, 77] }, { by: 'id', ids: [77, 42] }],
	[
		'name',
		{ by: 'name', names: ['Project'] },
		{ by: 'name', names: ['Project', 'Other'] },
		{ by: 'name', names: ['OTHER', 'project'] },
	],
	[
		'identity',
		pinned.repositories,
		bothPinned.repositories,
		{
			by: 'identity',
			identities: [
				{ id: 77, fullName: 'OWNER/other' },
				{ id: 42, fullName: 'owner/project' },
			],
		},
	],
] as const)(
	'compares, reuses and invalidates mixed grants selected by %s',
	async (by, single, multiple, reordered) => {
		const one = { ...exact, permissions: mixed };
		const two = {
			repository_selection: 'selected',
			repositories: [otherRepository, repository],
			permissions: { ...mixed, metadata: 'read' },
		};
		const upgraded = { ...two, permissions: changed };
		for (const shared of [false, true]) {
			const { make, requests, store, writes } = fixture([two, one, one, upgraded, two, upgraded, two]);
			const check = Effect.gen(function* () {
				const first = yield* make();
				const second = shared ? yield* make() : first;
				const small = { ...byId, repositories: single, permissions: mixed };
				const large = { ...byId, repositories: multiple, permissions: mixed };
				const equivalent = {
					...large,
					repositories: reordered,
					permissions: {
						repository_projects: 'admin',
						actions: 'read',
						workflows: 'write',
						organization_events: 'read',
					},
				} as const;
				const different = { ...large, permissions: changed };
				const smallBody = by === 'name' ? { repositories: ['project'] } : { repository_ids: [42] };
				const largeBody =
					by === 'name' ? { repositories: ['other', 'project'] } : { repository_ids: [42, 77] };

				expect(safeDiagnostic(yield* Effect.flip(first.installationToken(5, small))).reason).toBe(
					'RepositoryMismatch',
				);
				yield* first.installationToken(5, small);
				expect(safeDiagnostic(yield* Effect.flip(first.installationToken(5, large))).reason).toBe(
					'RepositoryMismatch',
				);
				expect(safeDiagnostic(yield* Effect.flip(first.installationToken(5, large))).reason).toBe(
					'PermissionMismatch',
				);
				expect(writes()).toBe(shared ? 1 : 0);

				const tokens = yield* Effect.all(
					[first.installationToken(5, large), second.installationToken(5, equivalent)],
					{ concurrency: 2 },
				);
				expect(tokens.map(Redacted.value)).toEqual(['secret-installation-5', 'secret-installation-5']);
				expect(requests).toHaveLength(5);
				yield* first.installationToken(5, different);
				yield* second.invalidateInstallationToken(5, equivalent);
				expect(Redacted.value(yield* second.installationToken(5, different))).toBe('secret-installation-6');
				expect(Redacted.value(yield* second.installationToken(5, small))).toBe('secret-installation-2');
				expect(Redacted.value(yield* first.installationToken(5, large))).toBe('secret-installation-7');
				expect(requests.map(({ body }) => body)).toEqual([
					{ ...smallBody, permissions: mixed },
					{ ...smallBody, permissions: mixed },
					{ ...largeBody, permissions: mixed },
					{ ...largeBody, permissions: mixed },
					{ ...largeBody, permissions: mixed },
					{ ...largeBody, permissions: changed },
					{ ...largeBody, permissions: mixed },
				]);
			}).pipe(Effect.provide(TestClock.layer()));
			await Effect.runPromise(
				shared ? check.pipe(Effect.provideService(InstallationTokenStore, store)) : check,
			);
		}
	},
);

test('enforces the documented 500 repository limit across strict selectors', async () => {
	const repositories = Array.from({ length: 501 }, (_, index) => ({
		id: index + 1,
		full_name: `owner/r${index}`,
	}));
	const selection = (count: number) => {
		const rows = Arr.makeBy(count, (i) => repositories[i]);
		return [
			{ by: 'id', ids: Arr.map(rows, ({ id }) => id) },
			{ by: 'name', names: Arr.map(rows, ({ full_name }) => full_name.slice(6)) },
			{ by: 'identity', identities: Arr.map(rows, ({ id, full_name }) => ({ id, fullName: full_name })) },
		] as const;
	};
	const grant = { ...exact, repositories: repositories.slice(0, 500) };
	const { make, requests } = fixture([grant, grant, grant]);
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* make();
			const token = (repositories: ReturnType<typeof selection>[number]) =>
				app.installationToken(5, { ...byId, repositories });
			for (const selector of selection(501))
				expect(safeDiagnostic(yield* Effect.flip(token(selector))).reason).toBe('InvalidScope');
			expect(requests).toHaveLength(0);
			for (const selector of selection(500)) yield* token(selector);
			expect(requests).toHaveLength(3);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each(['memory', 'shared'] as const)(
	'snapshots mutable inputs before deferred invalidation (%s)',
	async (mode) => {
		for (const strict of [true, false]) {
			const other = { repositories: [{ id: 43 }], permissions: { actions: 'read' } };
			const { make, requests, records, store, reads } = fixture([exact, other, exact]);
			const check = Effect.gen(function* () {
				const app = yield* make();
				const ids: [number] = [42];
				const permissions: { actions: 'read' | 'write' } = { actions: 'write' };
				const request = strict
					? { ...byId, repositories: { by: 'id' as const, ids }, permissions }
					: { repository_ids: ids, permissions };
				const lookup = app.installationToken(5, request);
				const client = app.installation(5, request);
				const layer = app.installationLayer(5, request);
				const invalidate = app.invalidateInstallationToken(5, request);
				ids[0] = 43;
				permissions.actions = 'read';
				const otherLookup = app.installationToken(5, request);
				expect(requests).toHaveLength(0);
				expect(reads()).toBe(0);
				expect(Redacted.value(yield* lookup)).toBe('secret-installation-1');
				expect(Redacted.value(yield* otherLookup)).toBe('secret-installation-2');
				expect(requests[0].body).toEqual(scope);
				expect(requests[1].body).toEqual({ repository_ids: [43], permissions: other.permissions });
				expect(records.size).toBe(mode === 'shared' ? 2 : 0);
				yield* invalidate;
				expect(Redacted.value(yield* lookup)).toBe('secret-installation-3');
				expect(Redacted.value(yield* otherLookup)).toBe('secret-installation-2');
				const get = Effect.flatMap(GitHub, (github) => github.raw('GET /installation/repositories'));
				for (const response of [
					yield* (yield* client).raw('GET /installation/repositories'),
					yield* Effect.provide(get, layer),
				])
					expect(response.data).toEqual({ authorization: 'Bearer secret-installation-3' });
				expect(requests).toHaveLength(3);
			}).pipe(Effect.provide(TestClock.layer()));
			await Effect.runPromise(
				mode === 'shared' ? check.pipe(Effect.provideService(InstallationTokenStore, store)) : check,
			);
		}
	},
);

test('isolates strict validation revisions while continuing to read permissive records', async () => {
	const { make, store, records, requests } = fixture([exact]);
	// Captured before versioning for app 3, installation 5, and the byId and scope requests.
	const previous = 'github:installation:v1:RHlTtKRSJGeqkjOcK0qxPtaAqH-Lb05fogvENB41Rek';
	const permissive = 'github:installation:v1:dNSDVKWbD5lcw8GRFKgB5RC1cq2xu3zohY7OAZNIFEo';
	records.set(previous, { token: 'previous', expiresAt: 600_000 });
	records.set(permissive, { token: 'permissive', expiresAt: 600_000 });
	await Effect.runPromise(
		Effect.gen(function* () {
			const first = yield* make();
			const second = yield* make();
			expect(Redacted.value(yield* first.installationToken(5, scope))).toBe('permissive');
			expect(Redacted.value(yield* first.installationToken(5, byId))).toBe('secret-installation-1');
			expect(Redacted.value(yield* second.installationToken(5, byId))).toBe('secret-installation-1');
			expect(requests).toHaveLength(1);
			expect(requests[0].body).toEqual(scope);
			expect(records.size).toBe(3);
			yield* second.invalidateInstallationToken(5, byId);
			expect([...records.keys()]).toEqual([previous, permissive]);
		}).pipe(Effect.provideService(InstallationTokenStore, store), Effect.provide(TestClock.layer())),
	);
});

test.each([
	[61, byId],
	[62, byId],
	[62, scope],
] as const)(
	'fails all waiters when a shared write finishes at %is for a 61s token (%o)',
	async (delay, request) => {
		const { make, store, requests, records } = fixture([
			{ ...exact, expires_at: '1970-01-01T00:01:01Z' },
			exact,
		]);
		await Effect.runPromise(
			Effect.gen(function* () {
				const started = yield* Latch.make();
				const finish = yield* Latch.make();
				const app = yield* make().pipe(
					Effect.provideService(InstallationTokenStore, {
						...store,
						put: (key, record) =>
							started.open.pipe(Effect.andThen(finish.await), Effect.andThen(store.put(key, record))),
					}),
				);
				const lookup = app.installationToken(5, request);
				const first = yield* Effect.forkChild(Effect.flip(lookup));
				yield* started.await;
				const second = yield* Effect.forkChild(Effect.flip(lookup), { startImmediately: true });
				yield* TestClock.adjust(delay * 1000);
				yield* finish.open;
				for (const fiber of [first, second]) {
					const failure = yield* Fiber.join(fiber);
					expect(failure.message).toContain('expired');
					expect(JSON.stringify(failure)).not.toContain('secret-installation');
				}
				expect(requests).toHaveLength(1);
				expect([...records.values()][0].expiresAt).toBe(1000);
				expect(Redacted.value(yield* lookup)).toBe('secret-installation-2');
				expect(requests).toHaveLength(2);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
);

test.each(['client', 'layer'] as const)(
	'strict %s rejects authorization overrides before dispatch',
	async (path) => {
		for (const source of [
			'configured',
			'request',
			'mint hook',
			'operation hook',
			'remove',
			'unchanged',
		] as const) {
			const { fetch, methods, requests } = fixture([exact]);
			await Effect.runPromise(
				Effect.gen(function* () {
					const app = yield* makeApp({
						jwt: Effect.succeed('app-jwt'),
						clientOptions: {
							fetch,
							headers: source === 'configured' ? { Authorization: 'Bearer configured-secret' } : undefined,
							beforeRequest: (request) => {
								const mint = request.url.endsWith('/access_tokens');
								if (source === (mint ? 'mint hook' : 'operation hook'))
									return Effect.succeed(HttpClientRequest.bearerToken(request, 'hook-secret'));
								if (!mint && source === 'remove')
									return Effect.succeed(HttpClientRequest.make('GET')(request.url));
								return Effect.succeed(HttpClientRequest.setHeader(request, 'x-hook', 'allowed'));
							},
						},
					});
					const operation = Effect.flatMap(GitHub, (github) =>
						github.raw(
							'GET /installation/repositories',
							source === 'request' ? { headers: { AUTHORIZATION: 'Bearer request-secret' } } : {},
						),
					);
					const run =
						path === 'client'
							? Effect.provideService(operation, GitHub, yield* app.installation(5, byId))
							: Effect.provide(operation, app.installationLayer(5, byId));
					expect(methods).toHaveLength(0);
					if (source === 'unchanged') {
						expect((yield* run).data).toEqual({ authorization: 'Bearer secret-installation-1' });
						expect(requests[0].authorization).toBe('Bearer app-jwt');
						expect(requests[0].body).toEqual(scope);
						expect(methods).toEqual(['POST', 'GET']);
					} else {
						const failure = yield* Effect.flip(run);
						expect(safeDiagnostic(failure).reason).toBe('AuthorizationOverride');
						expect(failure.isRetryable).toBe(false);
						expect(JSON.stringify(failure)).not.toContain('secret');
						expect(methods).toEqual(source === 'operation hook' || source === 'remove' ? ['POST'] : []);
					}
				}).pipe(Effect.provide(TestClock.layer())),
			);
		}
	},
);

test('rejects a configured authorization override before signing a direct strict mint', async () => {
	const { fetch, methods } = fixture([exact]);
	let signatures = 0;
	const app = await Effect.runPromise(
		makeApp({
			jwt: Effect.sync(() => {
				signatures++;
				return 'app-jwt';
			}),
			clientOptions: { fetch, headers: { authorization: 'Bearer configured-secret' } },
		}),
	);
	const failure = await Effect.runPromise(Effect.flip(app.installationToken(5, byId)));
	expect(safeDiagnostic(failure).reason).toBe('AuthorizationOverride');
	expect(methods).toEqual([]);
	expect(signatures).toBe(0);
});

test.each([
	['default', 'permissive'],
	['default', 'strict'],
	['header', 'permissive'],
	['header', 'strict'],
	['hook', 'permissive'],
	['hook', 'strict'],
] as const)('shares App pacing across mints (%s, %s first)', async (config, first) => {
	const { fetch, methods } = fixture([exact, exact]);
	const starts: number[] = [];
	await Effect.runPromise(
		Effect.gen(function* () {
			const clock = yield* Clock.Clock;
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					minRequestInterval: 250,
					headers: config === 'header' ? { 'x-example': 'value' } : undefined,
					beforeRequest: config === 'hook' ? (request) => Effect.succeed(request) : undefined,
					fetch: (url, init) => {
						starts.push(clock.currentTimeMillisUnsafe());
						return fetch(url, init);
					},
				},
			});
			yield* app.installationToken(5, first === 'strict' ? byId : scope);
			const next = app.installationToken(5, first === 'strict' ? scope : byId);
			const pending = yield* Effect.forkChild(next, { startImmediately: true });
			yield* TestClock.adjust(249);
			expect(starts).toEqual([0]);
			yield* TestClock.adjust(1);
			yield* Fiber.join(pending);
			expect(starts).toEqual([0, 250]);
			expect(methods).toEqual(['POST', 'POST']);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each([
	[false, false],
	[true, false],
	[false, true],
	[true, true],
] as const)(
	'strict write rechecks a queued token (shared=%s, second expiry=%s)',
	async (shared, expiresAgain) => {
		const { fetch, store, methods, requests } = fixture([
			{ ...exact, expires_at: '1970-01-01T00:01:01Z' },
			expiresAgain ? { ...exact, expires_at: '1970-01-01T00:02:03Z' } : exact,
		]);
		await Effect.runPromise(
			Effect.gen(function* () {
				// Exercise the earlier shared deadline while GitHub would still accept the token.
				const interval = shared && !expiresAgain ? 1000 : 62000;
				const sharedRead = yield* Latch.make();
				const refreshed = yield* Latch.make();
				const make = makeApp({
					appId: 3,
					jwt: Effect.succeed('app-jwt'),
					clientOptions: {
						fetch: async (url, init) => {
							const response = await fetch(url, init);
							if (requests.length === 2) refreshed.openUnsafe();
							return response;
						},
						minRequestInterval: interval,
					},
				});
				const app = yield* shared
					? make.pipe(
							Effect.provideService(InstallationTokenStore, {
								...store,
								get: (key) =>
									store.get(key).pipe(Effect.tap((value) => (value ? sharedRead.open : Effect.void))),
							}),
						)
					: make;
				const client = yield* app.installation(5, byId);
				yield* client.raw('GET /installation/repositories');
				const write = yield* Effect.forkChild(
					Effect.result(
						client.raw<{ authorization: string }>('POST /repos/owner/project/issues', { title: 'once' }),
					),
					{ startImmediately: true },
				);
				if (shared) yield* sharedRead.await;
				yield* TestClock.adjust(interval);
				yield* refreshed.await;
				yield* TestClock.adjust(interval);
				const result = yield* Fiber.join(write);
				expect(requests).toHaveLength(2);
				if (result._tag === 'Failure') {
					expect(expiresAgain).toBe(true);
					expect(result.failure.message).toContain('expired before dispatch');
					expect(result.failure.isRetryable).toBe(false);
					expect(methods).toEqual(['POST', 'GET', 'POST']);
				} else {
					expect(expiresAgain).toBe(false);
					expect(result.success.data.authorization).toBe('Bearer secret-installation-2');
					expect(methods).toEqual(['POST', 'GET', 'POST', 'POST']);
				}
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
);

test('strict requests refresh after a slow hook and expose only mint metadata', async () => {
	const { fetch, methods } = fixture([{ ...exact, expires_at: '1970-01-01T00:00:01Z' }, exact, {}]);
	const observed: string[] = [];
	await Effect.runPromise(
		Effect.gen(function* () {
			const app = yield* makeApp({
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch,
					beforeRequest: (request) =>
						request.method === 'GET' ? Effect.as(Effect.sleep(1000), request) : Effect.succeed(request),
					afterResponse: (response) =>
						Effect.gen(function* () {
							observed.push(response.request.method);
							if (response.request.method === 'POST') {
								expect(yield* Effect.orDie(response.text)).toBe('');
								expect(response.request.headers.authorization).toBeUndefined();
								expect(response.request.body._tag).toBe('Empty');
							}
						}),
				},
			});
			const client = yield* app.installation(5, byId);
			const task = yield* Effect.forkChild(
				client.raw<{ authorization: string }>('GET /installation/repositories'),
				{ startImmediately: true },
			);
			yield* TestClock.adjust(2000);
			expect((yield* Fiber.join(task)).data.authorization).toBe('Bearer secret-installation-2');
			yield* Effect.flip(app.installationToken(6, byId));
			expect(methods).toEqual(['POST', 'POST', 'GET', 'POST']);
			expect(observed).toEqual(['POST', 'POST', 'GET', 'POST']);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});

test.each(['url', 'method', 'scope', 'query'] as const)(
	'strict mint refuses changes to %s',
	async (change) => {
		const { fetch, methods } = fixture([exact]);
		await Effect.runPromise(
			Effect.gen(function* () {
				const app = yield* makeApp({
					jwt: Effect.succeed('app-jwt'),
					clientOptions: {
						fetch,
						beforeRequest: (request) =>
							Effect.succeed(
								change === 'url'
									? HttpClientRequest.make('POST')('https://example.invalid/', { headers: request.headers })
									: change === 'method'
										? HttpClientRequest.make('GET')(request.url, { headers: request.headers })
										: change === 'scope'
											? HttpClientRequest.bodyJsonUnsafe(request, {})
											: HttpClientRequest.make('POST')(request.url, {
													headers: request.headers,
													urlParams: { extra: 'value' },
												}),
							),
					},
				});
				expect((yield* Effect.flip(app.installationToken(5, byId))).message).toContain('only set headers');
				expect(methods).toEqual([]);
			}).pipe(Effect.provide(TestClock.layer())),
		);
	},
);

test.each([false, true])('strict mint veto prevents caching and dispatch (shared=%s)', async (shared) => {
	const { fetch, store, methods, records, writes } = fixture([exact, exact], {
		'x-github-request-id': 'mint-id',
		'set-cookie': 'private=secret',
	});
	const refusal = new GitHubError({ message: 'Rejected by caller' });
	let mints = 0;
	await Effect.runPromise(
		Effect.gen(function* () {
			const make = makeApp({
				appId: 3,
				jwt: Effect.succeed('app-jwt'),
				clientOptions: {
					fetch,
					afterResponse: (response) =>
						Effect.gen(function* () {
							if (response.request.method !== 'POST') return;
							expect(response.request.url).toBe('https://api.github.com/app/installations/5/access_tokens');
							expect(response.status).toBe(200);
							expect(response.headers['x-github-request-id']).toBe('mint-id');
							expect(response.headers['set-cookie']).toBeUndefined();
							expect(response.request.headers.authorization).toBeUndefined();
							expect(yield* Effect.orDie(response.text)).toBe('');
							if (++mints === 1) return yield* refusal;
						}),
				},
			});
			const app = yield* shared ? make.pipe(Effect.provideService(InstallationTokenStore, store)) : make;
			const client = yield* app.installation(5, byId);
			const operation = client.raw<{ authorization: string }>('GET /installation/repositories');
			expect(yield* Effect.flip(operation)).toBe(refusal);
			expect(methods).toEqual(['POST']);
			expect(records.size).toBe(0);
			expect(writes()).toBe(0);
			expect((yield* operation).data.authorization).toBe('Bearer secret-installation-2');
			expect(methods).toEqual(['POST', 'POST', 'GET']);
			expect(writes()).toBe(shared ? 1 : 0);
		}).pipe(Effect.provide(TestClock.layer())),
	);
});
