import { expect, expectTypeOf, test } from 'bun:test';
import { Effect, Schema } from 'effect';
import { webhookNames } from '../../src/generated/webhook-names.ts';
import { GitHub } from '../../src/index.ts';
import type { Endpoints, OperationId } from '../../src/rest.ts';
import { operation, routes, webhookSchema } from '../../src/rest.ts';

test('every API operation and webhook has a schema', () => {
	expect(Object.keys(routes)).toHaveLength(1295);
	expectTypeOf<(typeof routes)[OperationId]>().toEqualTypeOf<keyof Endpoints>();
	for (const name of Object.keys(routes) as OperationId[]) {
		const endpoint = operation(name);
		expect(Schema.isSchema(endpoint.parameters)).toBe(true);
		expect(Schema.isSchema(endpoint.response)).toBe(true);
	}
	expect(webhookNames).toHaveLength(277);
	for (const name of webhookNames) expect(Schema.isSchema(webhookSchema(name))).toBe(true);
	expect(Schema.is(webhookSchema('ping'))({})).toBe(true);
	expect(Schema.is(webhookSchema('issues.opened'))({ action: 'closed' })).toBe(false);
});

test('named operations infer and validate path, query, JSON and binary parameters', () => {
	const issue = operation('issues/create');
	expectTypeOf<typeof issue.parameters.Type>().toHaveProperty('title');
	expect(Schema.is(issue.parameters)({ owner: 'a', repo: 'b' })).toBe(false);
	expect(Schema.is(issue.parameters)({ owner: 'a', repo: 'b', title: 'New issue', body: 'Details' })).toBe(
		true,
	);
	expect(Schema.is(issue.parameters)({ owner: 1, repo: 'b', title: 'x' })).toBe(false);
	const upload = operation('repos/upload-release-asset');
	const file = { owner: 'a', repo: 'b', release_id: 1, name: 'file', body: new Uint8Array([5]) };
	expect(Schema.is(upload.parameters)(file)).toBe(true);
	expect(Schema.is(upload.parameters)({ ...file, name: undefined })).toBe(false);
	expect(Schema.is(upload.parameters)({ ...file, body: 42 })).toBe(false);
});
test('named operations issue lazy typed requests and reject malformed responses', async () => {
	const calls: string[] = [];
	const layer = GitHub.layer({
		fetch: async (url) => {
			calls.push(url);
			return Response.json(calls.length === 1 ? { TypeScript: 100 } : { TypeScript: 'wrong' });
		},
	});
	const languages = operation('repos/list-languages');
	const request = languages.execute({ owner: 'a', repo: 'b' }).pipe(Effect.provide(layer));
	expect(calls).toHaveLength(0);
	const result = await Effect.runPromise(request);
	expect(result.data.TypeScript).toBe(100);
	expect(calls).toEqual(['https://api.github.com/repos/a/b/languages']);
	const error = await Effect.runPromise(Effect.flip(request));
	expect(error._tag).toBe('SchemaError');
});
test('an invalid request fails in Effect before HTTP', async () => {
	let called = false;
	const layer = GitHub.layer({
		fetch: async () => {
			called = true;
			return Response.json({});
		},
	});
	// @ts-expect-error The owner is required at compile time as well.
	const request = operation('repos/get').execute({ repo: 'example' });
	expect((await Effect.runPromise(request.pipe(Effect.provide(layer), Effect.flip)))._tag).toBe(
		'SchemaError',
	);
	expect(called).toBe(false);
});

test('request bodies retain JSON variants, optionality, and names shared with a path', () => {
	const labels = operation('issues/set-labels');
	const issue = { owner: 'a', repo: 'b', issue_number: 1 };
	const examples: (typeof labels.parameters.Type)[] = [
		issue,
		{ ...issue, body: 'bug' },
		{ ...issue, body: ['bug'] },
		{ ...issue, body: [{ name: 'bug' }] },
		{ ...issue, body: { labels: ['bug'] } },
		{ ...issue, body: { labels: [{ name: 'bug' }] } },
	];
	for (const example of examples) expect(Schema.is(labels.parameters)(example)).toBe(true);
	expect(Schema.is(labels.parameters)({ ...issue, body: [42] })).toBe(false);
	expect(Schema.is(operation('markdown/render-raw').parameters)({})).toBe(true);
	const rename = operation('actions/update-repo-variable');
	const previous = { owner: 'a', repo: 'b', name: 'OLD' };
	const next: typeof rename.parameters.Type = { ...previous, body: { name: 'NEW' } };
	expect(Schema.is(rename.parameters)(next)).toBe(true);
	expect(Schema.is(rename.parameters)(previous)).toBe(false);
});

test('schema choices inherit shared properties and required fields', () => {
	const checks = operation('checks/create');
	const path = { owner: 'a', repo: 'b' };
	const check = { ...path, name: 'Deploy', head_sha: 'abc' };
	const valid: typeof checks.parameters.Type = { ...check, status: 'completed', conclusion: 'success' };
	expect(Schema.is(checks.parameters)(valid)).toBe(true);
	expect(Schema.is(checks.parameters)({ ...check, status: 'completed' })).toBe(false);
	expect(Schema.is(checks.parameters)({ ...path, status: 'queued' })).toBe(false);
});

test('validated GET and POST requests reject undeclared fields before HTTP', async () => {
	let requests = 0;
	const layer = GitHub.layer({
		fetch: async () => {
			requests++;
			return Response.json({});
		},
	});
	const get = operation('repos/get');
	const create = operation('issues/create');
	for (const extra of [
		{ headers: { authorization: 'injected' } },
		{ query: { state: 'closed' } },
		{ data: 'unexpected' },
		{ unexpected: true },
	]) {
		const repository = { owner: 'a', repo: 'b', ...extra };
		const issue = { ...repository, title: 'Bug' };
		expect(Schema.is(get.parameters)(repository)).toBe(false);
		expect(Schema.is(create.parameters)(issue)).toBe(false);
		const getError = await Effect.runPromise(
			get.execute(repository).pipe(Effect.provide(layer), Effect.flip),
		);
		const createError = await Effect.runPromise(
			create.execute(issue).pipe(Effect.provide(layer), Effect.flip),
		);
		expect(getError._tag).toBe('SchemaError');
		expect(createError._tag).toBe('SchemaError');
	}
	expect(requests).toBe(0);
});

test('dictionary keys stay inside JSON bodies and additional response fields survive validation', async () => {
	const exclusions = operation('copilot/set-copilot-content-exclusion-for-organization');
	const body = { headers: ['**/a'], org: [{ ifAnyMatch: ['b'] }] };
	const layer = GitHub.layer({
		fetch: async (url, init) => {
			expect(url).toBe('https://api.github.com/orgs/example/copilot/content_exclusion');
			expect(await new Response(init.body).json()).toEqual(body);
			return Response.json({ message: 'ok', extra: 1 });
		},
	});
	const result = await Effect.runPromise(
		exclusions.execute({ org: 'example', body }).pipe(Effect.provide(layer)),
	);
	expect(result.data).toHaveProperty('extra', 1);
	expect(Schema.is(exclusions.parameters)({ org: 'example', body: { headers: 42 } })).toBe(false);
});

test('webhook keys use event names and schema actions, including nested alternatives', () => {
	for (const name of [
		'discussion.closed',
		'discussion.reopened',
		'projects_v2.created',
		'projects_v2_item.edited',
		'projects_v2_status_update.deleted',
		'pull_request.review_requested',
		'pull_request.review_request_removed',
		'repository_dispatch',
	] as const) {
		expect(webhookNames).toContain(name);
		expect(Schema.isSchema(webhookSchema(name))).toBe(true);
	}
	const dispatch = webhookSchema('repository_dispatch');
	expectTypeOf<typeof dispatch.Type.action>().toEqualTypeOf<string>();
	expect(webhookNames.filter((key) => key.startsWith('repository_dispatch'))).toEqual([
		'repository_dispatch',
	]);
});
