import { expect, test } from 'bun:test';
import { Effect } from 'effect';
import { enterpriseCloudRequest, enterpriseRequest, enterpriseServerLayer } from '../../src/enterprise.ts';
import { GitHub } from '../../src/index.ts';

test.each(['/', '/api/v3/', '////', '/api/v3////'])(
	'Enterprise Server preserves one API prefix at %s',
	async (suffix) => {
		const host = `https://host.test${suffix}`;
		const calls: string[] = [];
		const result = await Effect.runPromise(
			Effect.gen(function* () {
				const client = yield* GitHub;
				yield* client.request('GET /repos/{owner}/{repo}', { owner: 'a', repo: 'b' });
				yield* enterpriseRequest('GET /enterprise/stats/repos');
				yield* enterpriseRequest('GET /orgs/{org}/projects', { org: 'a' });
				return yield* enterpriseRequest('POST /admin/users', { login: 'alice' });
			}).pipe(
				Effect.provide(
					enterpriseServerLayer(host, {
						fetch: async (url, init) => {
							calls.push(url);
							if (init.method === 'POST')
								expect(await new Response(init.body).json()).toEqual({ login: 'alice' });
							return Response.json({ login: 'alice' });
						},
					}),
				),
			),
		);
		expect(result.data.login).toBe('alice');
		expect(calls).toEqual(
			['repos/a/b', 'enterprise/stats/repos', 'orgs/a/projects', 'admin/users'].map(
				(path) => `https://host.test/api/v3/${path}`,
			),
		);
	},
);

test('Enterprise rejects long server URLs containing a query with a typed error', async () => {
	const server = `https://host.test${'/'.repeat(100_000)}?invalid`;
	const error = await Effect.runPromise(
		GitHub.pipe(Effect.provide(enterpriseServerLayer(server)), Effect.flip),
	);
	expect(error._tag).toBe('GitHubError');
	expect(error.message).toContain('query');
});

test('Enterprise management requests target the host root with multipart data', async () => {
	const result = await Effect.runPromise(
		enterpriseRequest('PUT /manage/v1/config/license', { apply: false, license: 'sample' }).pipe(
			Effect.provide(
				enterpriseServerLayer('https://host.test', {
					fetch: async (url, init) => {
						expect(url).toBe('https://host.test/manage/v1/config/license?apply=false');
						expect(init.body).toBeInstanceOf(FormData);
						if (init.body instanceof FormData) expect(init.body.get('license')).toBe('sample');
						return new Response(null, { status: 204 });
					},
				}),
			),
		),
	);
	expect(result.status).toBe(204);
});

test('Enterprise Server requests cannot send admin payloads to the public API', async () => {
	let calls = 0;
	const error = await Effect.runPromise(
		enterpriseRequest('POST /admin/users', { login: 'alice' }).pipe(
			Effect.provide(
				GitHub.layer({
					fetch: async () => {
						calls++;
						return Response.json({});
					},
				}),
			),
			Effect.flip,
		),
	);
	expect(error.message).toContain('/api/v3');
	expect(calls).toBe(0);
});

test('Enterprise Cloud sends credential filters as query parameters', async () => {
	const result = await Effect.runPromise(
		enterpriseCloudRequest('DELETE /enterprises/{enterprise}/credential-authorizations', {
			enterprise: 'acme',
			integration_id: 123,
		}).pipe(
			Effect.provide(
				GitHub.layer({
					fetch: async (url, init) => {
						expect(url).toBe(
							'https://api.github.com/enterprises/acme/credential-authorizations?integration_id=123',
						);
						expect(init.body == null).toBe(true);
						return Response.json({ message: 'done' });
					},
				}),
			),
		),
	);
	expect(result.data.message).toBe('done');
});

test('Enterprise initialization passes fields in the form and keeps headers separate', async () => {
	const result = await Effect.runPromise(
		enterpriseRequest('POST /manage/v1/config/init', {
			license: 'sample',
			password: 'example',
			headers: { 'x-example': 'test' },
		}).pipe(
			Effect.provide(
				enterpriseServerLayer('https://host.test', {
					fetch: async (url, init) => {
						expect(url).toBe('https://host.test/manage/v1/config/init');
						expect(new Headers(init.headers).get('x-example')).toBe('test');
						expect(init.body).toBeInstanceOf(FormData);
						if (init.body instanceof FormData)
							expect(Object.fromEntries(init.body)).toEqual({ license: 'sample', password: 'example' });
						return new Response(null, { status: 204 });
					},
				}),
			),
		),
	);
	expect(result.status).toBe(204);
});

test('Enterprise Copilot sends the exclusion dictionary as the complete JSON body', async () => {
	const exclusions = {
		'*': ['**/*.key'],
		'acme/example': [{ ifAnyMatch: ['**/*.env'] }],
		enterprise: ['private/**'],
	};
	const result = await Effect.runPromise(
		enterpriseCloudRequest('PUT /enterprises/{enterprise}/copilot/content_exclusion', {
			enterprise: 'acme',
			body: exclusions,
			headers: { 'x-example': 'test' },
		}).pipe(
			Effect.provide(
				GitHub.layer({
					fetch: async (url, init) => {
						expect(url).toBe('https://api.github.com/enterprises/acme/copilot/content_exclusion');
						expect(new Headers(init.headers).get('x-example')).toBe('test');
						expect(await new Response(init.body).json()).toEqual(exclusions);
						return Response.json({ message: 'updated' });
					},
				}),
			),
		),
	);
	expect(result.data.message).toBe('updated');
});
