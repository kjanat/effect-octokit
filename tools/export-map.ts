import mappings from './export-map.json' with { type: 'json' };
import type { Inventory } from './inventory.ts';

const map: Record<string, Record<string, string>> = mappings;

export function exportMapping(inventory: Inventory): string {
	const expected = Object.entries(inventory.packages)
		.flatMap(([pkg, info]) => info.values.map((name) => `${pkg}:${name}`))
		.sort();
	const expectedPackages = Object.keys(inventory.packages).sort();
	const recordedPackages = Object.keys(map).sort();
	if (expectedPackages.join('\n') !== recordedPackages.join('\n')) {
		throw Error('Export mapping package set differs from the locked inventory');
	}
	const recorded = Object.entries(map)
		.flatMap(([pkg, values]) => Object.keys(values).map((name) => `${pkg}:${name}`))
		.sort();
	const missing = expected.filter((key) => !recorded.includes(key));
	const extra = recorded.filter((key) => !expected.includes(key));
	if (missing.length || extra.length) {
		throw Error(
			`Export mapping drift; missing: ${missing.join(', ') || 'none'}; extra: ${extra.join(', ') || 'none'}`,
		);
	}
	for (const [pkg, values] of Object.entries(map)) {
		for (const [name, description] of Object.entries(values)) {
			if (!/^(binding|passthrough|gap): \S/.test(description)) {
				throw Error(`Invalid export mapping for ${pkg}:${name}`);
			}
		}
	}
	const lines = [
		'# Upstream export mapping',
		'',
		'Each row records one runtime export from the locked research inventory. A binding adapts an operation or configured object; a passthrough retains the upstream value. A gap identifies an export with no corresponding package-level adapter. Import upstream where a gap applies. Client capabilities are available only when installed on the supplied client.',
		'',
		'This table is generated from [export-map.json](../../tools/export-map.json). Run `bun run research:update` after reviewing changes. The check compares every runtime name against the installed, version-pinned research inventory; it does not prove behavioral parity.',
		'',
		'| Upstream package | Runtime export | Adapter mapping |',
		'| --- | --- | --- |',
	];
	for (const [pkg, info] of Object.entries(inventory.packages)) {
		for (const name of info.values) {
			lines.push(`| \`${pkg}@${info.version}\` | \`${name}\` | ${map[pkg][name]} |`);
		}
	}
	lines.push(
		'',
		'The type-only packages `@octokit/types`, `@octokit/openapi-types`, and `@octokit/openapi-webhooks-types` expose declarations rather than runtime values. The root adapter exports `Endpoints`, `PageInfoForward`, and `PageInfoBackward`; other upstream types remain available from their own packages.',
		'',
	);
	return lines.join('\n');
}
