import { expect, expectTypeOf, test } from 'bun:test';
import { resolve } from 'node:path';
import { Effect, Schema } from 'effect';
import type { Definition } from '../../src/generated/definition.ts';
import * as actions from '../../src/generated/rest/actions.ts';
import * as checks from '../../src/generated/rest/checks.ts';
import * as git from '../../src/generated/rest/git.ts';
import * as pulls from '../../src/generated/rest/pulls.ts';
import * as repos from '../../src/generated/rest/repos.ts';
import * as webhooks from '../../src/generated/rest/webhooks.ts';
import { GitHub } from '../../src/index.ts';
import { operation } from '../../src/rest/repos.ts';
import { webhookSchema } from '../../src/rest/webhooks.ts';
import type { OperationId } from '../../src/rest.ts';
import { routes } from '../../src/rest.ts';

function verifyComponentClosure(components: Record<string, Definition>, roots: unknown) {
	const reachable = new Set<string>();
	function visit(value: unknown) {
		if (!value || typeof value !== 'object') return;
		if ('$ref' in value && typeof value.$ref === 'string' && !reachable.has(value.$ref)) {
			reachable.add(value.$ref);
			visit(components[value.$ref]);
		}
		for (const child of Object.values(value)) visit(child);
	}
	visit(roots);
	expect([...reachable].sort()).toEqual(Object.keys(components).sort());
}

const domains = { actions, checks, git, pulls, repos };

test('each REST domain includes exactly its routes and reachable schema definitions', () => {
	for (const [name, domain] of Object.entries(domains)) {
		const expected = Object.fromEntries(Object.entries(routes).filter(([id]) => id.startsWith(`${name}/`)));
		expect(expected).toEqual(domain.routes);
		expect(Object.keys(domain.operations)).toEqual(Object.keys(expected));
		verifyComponentClosure(domain.components, domain.operations);
	}
	verifyComponentClosure(
		webhooks.components,
		Object.values(webhooks.webhookReferences).map(($ref) => ({ $ref })),
	);
	expect(Schema.is(webhookSchema('issues.opened'))({ action: 'closed' })).toBe(false);
});

test('repository operations retain precise route types, validate inputs and decode results', async () => {
	expectTypeOf<Parameters<typeof operation>[0]>().toEqualTypeOf<Extract<OperationId, `repos/${string}`>>();
	const languages = operation('repos/list-languages');
	expect(Schema.is(languages.parameters)({ owner: 'a' })).toBe(false);
	const result = await Effect.runPromise(
		languages
			.execute({ owner: 'a', repo: 'b' })
			.pipe(Effect.provide(GitHub.layer({ fetch: async () => Response.json({ TypeScript: 42 }) }))),
	);
	expect(result.data.TypeScript).toBe(42);
});

test('individual REST Worker bundles exclude unrelated operations and webhook schemas', async () => {
	const root = resolve(import.meta.dirname, '../..');
	const built = await Bun.file(resolve(root, 'dist/rest.mjs')).exists();
	async function bundle(name: string) {
		const entry = built ? `dist/${name}.mjs` : `src/${name}.ts`;
		const result = await Bun.build({
			entrypoints: [resolve(root, entry)],
			target: 'browser',
			minify: true,
			external: ['effect', 'effect/*'],
		});
		if (!result.success) throw new AggregateError(result.logs, entry);
		return result.outputs[0];
	}
	const full = await bundle('rest');
	for (const [name, domain] of Object.entries(domains)) {
		const output = await bundle(`rest/${name}`);
		expect(output.size).toBeLessThan(full.size / 5);
		const code = await output.text();
		expect(code).not.toContain('issues.opened');
		for (const id of Object.keys(routes))
			expect(code.includes(`"${id}"`)).toBe(Object.hasOwn(domain.routes, id));
	}
	const hooks = await bundle('rest/webhooks');
	expect(hooks.size).toBeLessThan(full.size);
	expect(await hooks.text()).not.toContain('repos/list-languages');
});
