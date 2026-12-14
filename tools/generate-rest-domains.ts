import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { OperationDefinitions } from '../src/rest/operation.ts';
import type { Definition } from './rest-types.ts';

const domains = ['actions', 'checks', 'git', 'pulls', 'repos', 'other', 'webhooks'];

function record(entries: Record<string, unknown>) {
	return (
		'{\n' +
		Object.entries(entries)
			.map(([name, value]) => `\t${JSON.stringify(name)}: ${JSON.stringify(value)}`)
			.join(',\n') +
		'\n}'
	);
}

export async function generateRestDomains(
	directory: string,
	banner: string,
	routes: Record<string, string>,
	operations: OperationDefinitions,
	components: Record<string, Definition>,
	webhookReferences: Record<string, string>,
) {
	await mkdir(directory, { recursive: true });
	const usage = new Map<string, Set<string>>();
	function visit(name: string, domain: string) {
		const owners = usage.get(name) ?? new Set<string>();
		if (owners.has(domain)) return;
		owners.add(domain);
		usage.set(name, owners);
		const definition = components[name];
		if (!definition) throw Error(`Missing component ${name}`);
		scan(definition, domain);
	}
	function scan(d: Definition, domain: string) {
		if (d.$ref) visit(d.$ref, domain);
		if (d.items) scan(d.items, domain);
		if (typeof d.additionalProperties === 'object') scan(d.additionalProperties, domain);
		for (const child of [
			...Object.values(d.properties ?? {}),
			...(d.oneOf ?? []),
			...(d.anyOf ?? []),
			...(d.allOf ?? []),
		])
			scan(child, domain);
	}
	const routeGroups = new Map<string, Record<string, string>>();
	for (const [id, path] of Object.entries(routes)) {
		const prefix = id.split('/')[0];
		const domain = domains.includes(prefix) ? prefix : 'other';
		const group = routeGroups.get(domain) ?? {};
		group[id] = path;
		routeGroups.set(domain, group);
		scan(operations[path].parameters, domain);
		scan(operations[path].response, domain);
	}
	for (const name of Object.values(webhookReferences)) visit(name, 'webhooks');

	// Components used by exactly the same domains share a module, including cyclic references.
	const chunks = new Map<string, Record<string, Definition>>();
	for (const [name, owners] of usage) {
		const key = [...owners].sort().join('-');
		const entries = chunks.get(key) ?? {};
		entries[name] = components[name];
		chunks.set(key, entries);
	}

	const writeData = (name: string, entries: Record<string, unknown>) =>
		writeFile(join(directory, `${name}.json`), `${record(entries)}\n`);
	for (const [key, entries] of chunks) await writeData(`components-${key}`, entries);
	for (const domain of domains) {
		const imports = [...chunks.keys()].filter((key) => key.split('-').includes(domain)).sort();
		const lines = imports.map(
			(key, i) => `import group${i} from './components-${key}.json' with { type: 'json' };`,
		);
		lines.unshift("import type { Definition } from '../definition.ts';");
		lines.push(
			`export const components = { ${imports.map((_, i) => `...group${i}`).join(', ')} } as unknown as Record<string, Definition>;`,
		);
		if (domain === 'webhooks') {
			lines.push(`export const webhookReferences = ${record(webhookReferences)} as const;`);
		} else {
			const group = routeGroups.get(domain);
			if (!group) throw Error(`Missing domain ${domain}`);
			const definitions = Object.entries(group).map(([id, path]) => [id, operations[path]]);
			await writeData(`operations-${domain}`, Object.fromEntries(definitions));
			lines.unshift(
				"import type { OperationDefinitions } from '../../rest/operation.ts';",
				`import definitions from './operations-${domain}.json' with { type: 'json' };`,
			);
			if (domain !== 'other') lines.push(`export const routes = ${record(group)} as const;`);
			lines.push('export const operations = definitions as unknown as OperationDefinitions;');
		}
		await writeFile(join(directory, `${domain}.ts`), `${banner}${lines.join('\n')}\n`);
	}

	// Only retire component chunks after all new imports and data have been written.
	for (const file of await readdir(directory)) {
		const group = /^components-([a-z-]+)\.json$/.exec(file)?.[1];
		if (
			group &&
			!chunks.has(group) &&
			group
				.split('-')
				.every((domain, i, owners) => domains.includes(domain) && (i === 0 || owners[i - 1] < domain))
		)
			await unlink(join(directory, file));
	}
}
