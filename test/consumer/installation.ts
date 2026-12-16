import assert from 'node:assert/strict';
import { GitHub, safeDiagnostic } from '@kjanat/effect-octokit';
import type {
	GitHubApp,
	InstallationScope,
	StrictInstallationTokenRequest,
} from '@kjanat/effect-octokit/app';
import { InstallationTokenGrantError, makeApp } from '@kjanat/effect-octokit/app';
import { Effect, Redacted } from 'effect';

const scope: InstallationScope = { repository_ids: [42], permissions: { actions: 'write' } };
const request = {
	verification: 'strict',
	repositories: { by: 'identity', identities: [{ id: 42, fullName: 'Owner/Project' }] },
	permissions: {
		organization_events: 'read',
		workflows: 'write',
		actions: 'write',
		repository_projects: 'admin',
	},
} satisfies StrictInstallationTokenRequest;

export function invalidStrictRequests(app: GitHubApp) {
	return [
		// @ts-expect-error Read-only permission.
		app.installationToken(5, { ...request, permissions: { organization_events: 'write' } }),
		// @ts-expect-error Write-only permission.
		app.installation(5, { ...request, permissions: { workflows: 'read' } }),
		// @ts-expect-error Actions has no admin level.
		app.installationLayer(5, { ...request, permissions: { actions: 'admin' } }),
		// @ts-expect-error Project permissions have no owner level.
		app.invalidateInstallationToken(5, { ...request, permissions: { repository_projects: 'owner' } }),
		// @ts-expect-error Strict requests accept only known permission names.
		app.installationToken(5, { ...request, permissions: { actions: 'read', future_name: 'read' } }),
		// @ts-expect-error Strict requests must specify permissions.
		app.installationToken(5, { verification: 'strict', repositories: { by: 'id', ids: [42] } }),
		// @ts-expect-error Strict requests must pick a repository selector.
		app.installation(5, { verification: 'strict', permissions: {} }),
		// @ts-expect-error A strict selector must be nonempty.
		app.installationLayer(5, { ...request, repositories: { by: 'identity', identities: [] } }),
		app.invalidateInstallationToken(5, {
			...request,
			// @ts-expect-error The same strict selector cannot specify IDs and identities.
			repositories: { by: 'id', ids: [42], identities: [{ id: 42, fullName: 'Owner/Project' }] },
		}),
		// @ts-expect-error The same strict request cannot specify both an ID list and a pinned selection.
		app.installationToken(5, { ...request, repository_ids: [42] }),
		// @ts-expect-error Strict requests use the second argument.
		app.installationToken(5, scope, {}),
	];
}

let mints = 0;
const run = Effect.runPromise;
const app = await run(
	makeApp({
		jwt: Effect.succeed('app'),
		clientOptions: {
			fetch: async (url, init) => {
				if (!url.endsWith('/access_tokens')) {
					return Response.json({ authorization: new Headers(init.headers).get('authorization') });
				}
				mints++;
				return Response.json(
					{
						token: `installation-${mints}`,
						expires_at: new Date(Date.now() + 3_600_000).toISOString(),
						repositories: [{ id: 42, full_name: 'owner/project' }],
						permissions: request.permissions,
					},
					{ headers: { 'x-github-request-id': 'REQ-123', 'set-cookie': 'private-cookie' } },
				);
			},
		},
	}),
);

assert.equal(Redacted.value(await run(app.installationToken(5))), 'installation-1');
assert.equal(Redacted.value(await run(app.installationToken(5, scope))), 'installation-2');
assert.equal(Redacted.value(await run(app.installationToken(5, request))), 'installation-3');
const client = await run(app.installation(5, request));
assert.deepEqual((await run(client.raw('GET /installation/repositories'))).data, {
	authorization: 'Bearer installation-3',
});
await run(app.invalidateInstallationToken(5, request));
const useLayer = (input: StrictInstallationTokenRequest) =>
	Effect.flatMap(GitHub, (github) => github.raw('GET /installation/repositories')).pipe(
		Effect.provide(app.installationLayer(5, input)),
	);
assert.deepEqual((await run(useLayer(request))).data, { authorization: 'Bearer installation-4' });
const failure = await run(
	useLayer({
		...request,
		repositories: { by: 'identity', identities: [{ id: 42, fullName: 'wrong/project' }] },
	}).pipe(Effect.flip),
);
assert.ok(failure instanceof InstallationTokenGrantError);
assert.equal(failure.reason, 'RepositoryMismatch');
assert.equal(safeDiagnostic(failure).reason, failure.reason);
assert.equal(failure.toWorkflowFailure().reason, failure.reason);
assert.equal(safeDiagnostic(failure).requestId, 'REQ-123');
assert.equal(failure.toWorkflowFailure().requestId, 'REQ-123');
assert.ok(!JSON.stringify(failure).includes('private-cookie'));
const override = await run(
	Effect.flip(
		client.request('GET /installation/repositories', {
			headers: { Authorization: 'Bearer override' },
		}),
	),
);
assert.ok(override instanceof InstallationTokenGrantError);
assert.equal(override.reason, 'AuthorizationOverride');

await run(app.installationToken(5, { ...request, repositories: { by: 'name', names: ['Project'] } }));
await run(app.installationToken(5, { ...request, repositories: { by: 'id', ids: [42] } }));
await run(app.installationToken(5, { permissions: { future_name: 'manage' } }));
assert.equal(mints, 8);
