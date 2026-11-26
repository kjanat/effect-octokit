import { dirname, join } from 'node:path';
import { Console, Effect, FileSystem, Stream } from 'effect';
import { exportMapping } from './export-map.ts';
import type { Inventory, MethodSpec } from './inventory.ts';
import { collectInventory } from './inventory.ts';
import { runCommand, runMain } from './runtime.ts';

const docs = join(import.meta.dirname, '../docs/upstream');
const request = '@octokit/request';
const methods = '@octokit/plugin-rest-endpoint-methods';
const paginate = '@octokit/plugin-paginate-rest';
const empty = '—';
const mark = (enabled: boolean) => (enabled ? 'yes' : empty);
const code = (s: string) => `\`${s.replaceAll('|', '&#124;').replaceAll('\n', ' ')}\``;
const count = (n: number) => n.toLocaleString('en-US');
const source = (data: Inventory, pkg: string, path: string) =>
	`https://unpkg.com/${pkg}@${data.packages[pkg].version}/${path}`;
type Pages = Record<string, string>;
function table(headers: string[], rows: (string | number)[][], align = headers.map(() => '---')) {
	return [headers, align, ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
}
function entries<T>(record: Record<string, T>): [string, T][] {
	return Object.keys(record)
		.sort()
		.map((key) => [key, record[key]]);
}
function behavior([, defaults, decorations]: MethodSpec) {
	const fields: string[] = [];
	if (defaults && Object.keys(defaults).length) fields.push(`defaults ${code(JSON.stringify(defaults))}`);
	for (const [key, value] of Object.entries(decorations ?? {})) {
		if (key === 'deprecated') fields.push('deprecated');
		else if (key === 'renamed' && Array.isArray(value)) fields.push(`renamed to ${code(value.join('.'))}`);
		else fields.push(`${code(key)} ${code(JSON.stringify(value))}`);
	}
	return fields.join(', ') || empty;
}

function routeDifferences(data: Inventory, named: Set<string>, paginated: Set<string>) {
	const versions = new Map<string, { routes: Set<string>; consumers: string[] }>();
	for (const consumer of Object.keys(data.types)) {
		const { version, routes } = data.types[consumer];
		const group = versions.get(version);
		if (group) {
			if (group.routes.size !== routes.length || routes.some((route) => !group.routes.has(route))) {
				throw Error(`Conflicting route tables for ${version}`);
			}
			group.consumers.push(consumer);
		} else versions.set(version, { routes: new Set(routes), consumers: [consumer] });
	}
	const raw = new Set(data.types[request].routes);
	const all = new Set([...named, ...paginated]);
	for (const { routes } of versions.values()) for (const route of routes) all.add(route);
	const rows: string[][] = [];
	for (const route of [...all].sort()) {
		const membership = [
			named.has(route),
			...Array.from(versions.values(), (group) => group.routes.has(route)),
		];
		if (!membership.every(Boolean)) {
			rows.push([code(route), ...membership.map(mark), mark(paginated.has(route))]);
		}
	}
	const labels = [...versions.keys()];
	return [
		'# Route-only entries and version differences',
		'',
		...Array.from(
			versions,
			([v, { routes, consumers }]) =>
				`- \`@octokit/types@${v}\` (${count(routes.size)} literal routes) is used by ${consumers
					.map(code)
					.join(', ')}.`,
		),
		'',
		`${[...raw].filter((route) => !named.has(route)).length} request routes have no named method at this baseline. ${
			[...named].filter((route) => !raw.has(route)).length
		} distinct named route templates are absent from the request map. An absent literal can still be passed via the dynamic overload. Match exact upstream route strings, including template variables.`,
		'',
		'This table lists every route without a named method and every named route missing from a type map. Other routes are covered by the namespace tables and appear in every type map. The final column is the pagination plugin’s own classification.',
		'',
		[
			'[Named methods](README.md)',
			...labels.map(
				(v) => `[Types ${v}](https://unpkg.com/@octokit/types@${v}/dist-types/generated/Endpoints.d.ts)`,
			),
		].join(' · '),
		'',
		table(['Exact route', 'Named', ...labels.map((v) => `Types ${v}`), 'Pagination'], rows),
		'',
	].join('\n');
}

function rest(data: Inventory): Pages {
	const pages: Pages = {};
	const named = new Set<string>();
	const paginated = new Set<string>(data.paginatingEndpoints);
	const counts: (string | number)[][] = [];
	let total = 0;
	for (const [ns, group] of entries(data.endpoints)) {
		if (!/^[A-Za-z][A-Za-z0-9]*$/.test(ns)) throw Error(`Invalid namespace ${ns}`);
		const rows = entries(group).map(([name, spec]) => {
			named.add(spec[0]);
			return [code(name), code(spec[0]), mark(paginated.has(spec[0])), behavior(spec)];
		});
		total += rows.length;
		counts.push([
			`[${ns}](${ns}.md)`,
			rows.length,
			Object.values(group).filter(([route]) => paginated.has(route)).length,
		]);
		pages[`rest/${ns}.md`] = [
			`# rest.${ns}`,
			'',
			`Octokit exposes these methods on ${code(
				`octokit.rest.${ns}`,
			)}. The last column lists defaults and decorations applied by the SDK.`,
			'',
			'[Catalogue and sources](README.md)',
			'',
			table(['Method', 'Upstream route', 'Pagination', 'SDK behavior'], rows),
			'',
		].join('\n');
	}
	pages['rest/README.md'] = [
		'# Find a REST endpoint',
		'',
		`The standard profile has **${count(
			total,
		)} named methods** across **${counts.length} namespaces** covering **${named.size} distinct route templates**. Paginate-rest publishes **${paginated.size} known routes**. The raw request declaration resolves **${count(
			data.types[request].routes.length,
		)} literal routes**. These are separately versioned sets.`,
		'',
		'Choose a namespace to look up the Octokit method, HTTP route and any SDK-specific defaults. A “yes” in the pagination column means the exact route appears in the pagination plugin. These counts describe the upstream SDK.',
		'',
		`[Standalone plugin differences](plugins.md) · [Route-only entries and version differences](routes.md) · [Adapter design](../../../src/octokit/rest/README.md) · [Named endpoint table](${`https://unpkg.com/${methods}@${
			data.standardVersions[methods]
		}/dist-src/generated/endpoints.js`}) · [Pagination table](${`https://unpkg.com/${paginate}@${
			data.standardVersions[paginate]
		}/dist-src/generated/paginating-endpoints.js`})`,
		'',
		table(['Namespace', 'Named methods', 'Methods on a listed pagination route'], counts, [
			'---',
			'---:',
			'---:',
		]),
		'',
	].join('\n');
	pages['rest/routes.md'] = routeDifferences(data, named, paginated);
	const alternate = new Set<string>(data.standalonePagination);
	const delta: string[][] = [];
	for (const ns of [
		...new Set([...Object.keys(data.endpoints), ...Object.keys(data.standaloneEndpoints)]),
	].sort()) {
		const first = data.endpoints[ns] ?? {},
			second = data.standaloneEndpoints[ns] ?? {};
		for (const name of [...new Set([...Object.keys(first), ...Object.keys(second)])].sort()) {
			const summarize = (spec: MethodSpec | undefined) =>
				spec ? `${code(spec[0])} ${behavior(spec)}` : empty;
			const before = summarize(first[name]),
				after = summarize(second[name]);
			if (before !== after) delta.push([code(`${ns}.${name}`), before, after]);
		}
	}
	const routes = [...new Set([...paginated, ...alternate])]
		.sort()
		.filter((route) => paginated.has(route) !== alternate.has(route));
	pages['rest/plugins.md'] = [
		'# Compare REST plugins',
		'',
		`The umbrella client uses endpoint methods ${data.standardVersions[methods]} and pagination ${
			data.standardVersions[paginate]
		}. The research installation also includes standalone methods ${data.packages[methods].version} and pagination ${
			data.packages[paginate].version
		}. Both method lists are checked against their runtime exports. An em dash in place of a route means that method is absent.`,
		'',
		'[Standard client methods](README.md) · [Package versions](../profiles.md)',
		'',
		table(['Method', 'Umbrella route and behavior', 'Standalone route and behavior'], delta),
		'',
		'## Pagination differences',
		'',
		table(
			['Route', 'Umbrella', 'Standalone'],
			routes.map((route) => [code(route), mark(paginated.has(route)), mark(alternate.has(route))]),
		),
		'',
	].join('\n');
	return pages;
}
function enterprise(data: Inventory): Pages {
	const pages: Pages = {};
	const groups: Record<
		string,
		Map<string, { name: string; route: string; details: string; labels: string[] }>
	> = {};
	const profiles: (string | number)[][] = [];
	for (const [key, profile] of entries(data.enterprise)) {
		const label =
			key === 'cloud' ? 'Cloud' : `${key.slice(0, 1)}.${key.slice(1).replace('-admin', ' admin')}`;
		const url = source(data, profile.pkg, `dist-src/generated/${profile.filename}`);
		let total = 0;
		for (const [ns, ops] of Object.entries(profile.methods)) {
			const group =
				key === 'cloud'
					? 'cloud'
					: key.endsWith('-admin')
						? 'admin'
						: `server-${ns[0] < 'h' ? 'a-g' : ns[0] < 'q' ? 'h-p' : 'q-z'}`;
			groups[group] ??= new Map();
			const map = groups[group];
			for (const [method, spec] of Object.entries(ops)) {
				total++;
				const name = `${ns}.${method}`,
					route = spec[0],
					details = behavior(spec);
				const id = [name, route, details].join('\0');
				const row = map.get(id) ?? { name, route, details, labels: [] };
				row.labels.push(label);
				map.set(id, row);
			}
		}
		profiles.push([label, total, `[Published table](${url})`]);
	}
	for (const [group, map] of entries(groups)) {
		const rows = [...map.keys()].sort().map((id) => {
			const row = map.get(id);
			if (!row) throw Error(`Missing enterprise method ${id}`);
			const { name, route, details, labels } = row;
			return [code(name), code(route), labels.join(', '), details];
		});
		pages[`enterprise/${group}.md`] = [
			`# Enterprise methods · ${group}`,
			'',
			'[Profile definitions and source tables](README.md)',
			'',
			table(['Method', 'Exact SDK route', 'Profiles', 'SDK behavior'], rows),
			'',
		].join('\n');
	}
	const extra = data.enterpriseUnexported.length
		? ` The tarball also contains unexported tables ${data.enterpriseUnexported.map(code).join(', ')}.`
		: '';
	pages['enterprise/README.md'] = [
		'# Enterprise plugin coverage',
		'',
		'Separate optional client profiles. The Enterprise Cloud plugin and each GHES regular/admin factory supply top-level SDK namespaces. Package version determines the available factories. A server release is never inferred from the existence of a method in the standard Octokit REST catalogue.',
		'',
		`Each row counts the names in the endpoint table for an exported factory.${extra}`,
		'',
		table(['Factory profile', 'Named methods', 'Published endpoint data'], profiles, ['---', '---:', '---']),
		'',
		'Profiles with the same method, route and decoration share a row. A change of route or default gets a separate row.',
		'',
		...Object.keys(groups)
			.sort()
			.map((group) => `- [${group}](${group}.md)`),
		'',
	].join('\n');
	return pages;
}
function webhookEvents(data: Inventory) {
	const families: Record<string, string[]> = {};
	for (const event of data.emitterEventNames) {
		const [family, ...suffix] = event.split('.');
		const action = suffix.join('.');
		families[family] ??= [];
		families[family].push(action);
	}
	const rows = entries(families).map(([family, actions]) => [
		code(family),
		mark(actions.includes('')),
		actions.filter(Boolean).map(code).join(', ') || empty,
	]);
	const pkg = '@octokit/webhooks';
	return [
		'# Webhook event and action inventory',
		'',
		`The exported emitter table in @octokit/webhooks ${
			data.packages[pkg].version
		} contains ${data.emitterEventNames.length} registration names. In each row, a bare subscription listens to the event; action suffixes form names such as \`pull_request.opened\`. Use the upstream payload mapping for narrowing, and preserve \`onAny\` and \`onError\` independently. The SDK’s table is a release snapshot.`,
		'',
		`[Webhook binding](../../src/octokit/webhooks/README.md) · [Published event names](${source(
			data,
			pkg,
			'dist-src/generated/webhook-names.js',
		)})`,
		'',
		table(['Event', 'Bare subscription', 'Action suffixes'], rows),
		'',
	].join('\n');
}
function packageExports(data: Inventory, doc: string) {
	const headers = ['Package and release', 'Runtime values'];
	const pattern = /^\|[ \t]*Package and release[ \t]*\|[ \t]*Runtime values[ \t]*\|\n(?:\|[^\n]*\|\n)+/gm;
	if ([...doc.matchAll(pattern)].length !== 1) throw Error('Expected one exports table in profiles.md');
	const rows = entries(data.packages).map(([name, info]) => [
		`[${name} ${info.version}](${source(data, name, 'package.json')})`,
		info.values.map(code).join(', ') || 'Type declarations',
	]);
	return doc.replace(pattern, () => `${table(headers, rows)}\n`);
}
runMain(
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem;
		const [mode, ...extra] = process.argv.slice(2);
		if (extra.length || !['--write', '--check'].includes(mode)) {
			return yield* Effect.fail(Error('Use --write or --check'));
		}
		const data = yield* collectInventory();
		const pages = {
			...rest(data),
			...enterprise(data),
			'export-mapping.md': exportMapping(data),
			'webhook-events.md': webhookEvents(data),
			'profiles.md': packageExports(data, yield* fs.readFileString(join(docs, 'profiles.md'))),
		};
		let differences = 0;
		for (const [file, markdown] of Object.entries(pages)) {
			const dest = join(docs, file);
			const content = yield* runCommand(process.execPath, ['fmt', '--no-script', '--stdin-filepath', dest], {
				cwd: join(docs, '../..'),
				stdin: Stream.encodeText(Stream.make(markdown)),
			});
			if ((yield* fs.exists(dest)) && (yield* fs.readFileString(dest)) === content) continue;
			differences++;
			yield* Console.log(file);
			if (mode === '--write') {
				yield* fs.makeDirectory(dirname(dest), { recursive: true });
				yield* fs.writeFileString(dest, content);
			}
		}
		for (const [dir, heading] of [
			['rest', '# rest.'],
			['enterprise', '# Enterprise methods · '],
		]) {
			for (const name of yield* fs.readDirectory(join(docs, dir))) {
				const file = `${dir}/${name}`;
				if (
					name.endsWith('.md') &&
					!(file in pages) &&
					(yield* fs.readFileString(join(docs, file))).startsWith(heading)
				) {
					differences++;
					yield* Console.log(`${file} (obsolete)`);
					if (mode === '--write') yield* fs.remove(join(docs, file));
				}
			}
		}
		yield* Console.log(`${Object.keys(pages).length} catalogues checked, ${differences} differences`);
		if (mode === '--check' && differences) {
			return yield* Effect.fail(Error('Regenerate the catalogues with bun run research:update'));
		}
	}),
);
